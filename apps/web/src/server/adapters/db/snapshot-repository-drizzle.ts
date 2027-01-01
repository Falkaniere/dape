import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Snapshot } from '@dape/core';
import type { Tx } from '../../ports/db-transaction-executor';
import type { SnapshotRepository } from '../../ports/snapshot-repository';
import { drizzleOf } from './with-user-db-transaction';
import {
  toCents, toCentsOrNull, toReferenceMonth, toReferenceMonthOrNull, toDate, toDateOrNull, toPpmOrNull,
} from './converters';
import { latestBalancePerDay } from './latest-balance-per-day';
import * as t from './schema';

/** Reads the user's full snapshot from the transaction. RLS guarantees the scope; only current transactions and active registry rows. */
export class SnapshotRepositoryDrizzle implements SnapshotRepository {
  async dataVersion(tx: Tx): Promise<number> {
    const [u] = await drizzleOf(tx).select({ version: t.profiles.dataVersion }).from(t.profiles);
    return u?.version ?? 0;
  }

  async load(tx: Tx): Promise<{ snapshot: Snapshot; dataVersion: number }> {
    const db = drizzleOf(tx);

    const [user] = await db.select({ version: t.profiles.dataVersion }).from(t.profiles);
    const accounts = await db.select().from(t.accounts).where(isNull(t.accounts.archivedAt));
    const balances = latestBalancePerDay(await db.select().from(t.reportedBalances).orderBy(t.reportedBalances.createdAt));
    const cards = await db.select().from(t.cards);
    const statements = await db.select().from(t.statements);
    const transactions = await db.select().from(t.transactions).where(isNull(t.transactions.undoneAt));
    const printed = new Set((await db.select({ id: t.transactions.id }).from(t.transactions)
      .innerJoin(t.proposals, eq(t.proposals.id, t.transactions.proposalId))
      .where(and(eq(t.transactions.source, 'photo'), isNull(t.transactions.undoneAt), sql`${t.proposals.data} ->> 'statementMonth' is not null`))).map((r) => r.id));
    const installments = await db
      .select({ p: t.installments })
      .from(t.installments)
      .innerJoin(t.transactions, and(eq(t.installments.userId, t.transactions.userId), eq(t.installments.transactionId, t.transactions.id)))
      .where(isNull(t.transactions.undoneAt));
    const bills = await db.select().from(t.bills).where(isNull(t.bills.archivedAt));
    const billChanges = await db.select().from(t.billChanges).orderBy(t.billChanges.createdAt);
    const incomes = await db.select().from(t.incomes).where(isNull(t.incomes.archivedAt));
    const receivables = await db.select().from(t.receivables);
    const debts = await db.select().from(t.debts);
    const owners = await db
      .select({ transactionId: t.receivables.transactionId, nickname: t.counterparts.nickname })
      .from(t.receivables)
      .innerJoin(t.counterparts, and(eq(t.receivables.userId, t.counterparts.userId), eq(t.receivables.counterpartId, t.counterparts.id)));
    const counterpartOf = new Map(owners.map((o) => [o.transactionId, o.nickname]));

    const snapshot: Snapshot = {
      accounts: accounts.map((c) => ({ id: c.id, name: c.name, type: c.type, inCash: c.inCash, inPosition: c.inPosition })),
      reportedBalances: balances.map((s) => ({ accountId: s.accountId, debtId: s.debtId, date: toDate(s.date), amount: toCents(s.amountCents) })),
      cards: cards.map((c) => ({
        id: c.id, name: c.name, closingDay: c.closingDay, dueDay: c.dueDay, paymentAccountId: c.paymentAccountId, archived: c.archivedAt !== null,
      })),
      statements: statements.map((f) => ({
        id: f.id, cardId: f.cardId, referenceMonth: toReferenceMonth(f.referenceMonth), closesAt: toDate(f.closesAt),
        dueAt: toDate(f.dueAt), reportedTotal: toCentsOrNull(f.reportedTotalCents),
      })),
      transactions: transactions.map((l) => ({
        id: l.id, type: l.type, amount: toCents(l.amountCents), totalAmount: toCents(l.totalAmountCents),
        date: toDate(l.date), accountId: l.accountId, cardId: l.cardId, destinationAccountId: l.destinationAccountId, statementId: l.statementId,
        debtId: l.debtId, billId: l.billId, referenceMonth: toReferenceMonthOrNull(l.referenceMonth), incomeId: l.incomeId,
        receivableId: l.receivableId, reversedId: l.reversedId, nInstallments: l.installments, source: l.source, externalId: l.externalId,
        description: l.description, category: l.category, counterpart: counterpartOf.get(l.id) ?? null,
        ...(printed.has(l.id) && { printedOnStatement: true }),
      })),
      installments: installments.map(({ p }) => ({
        transactionId: p.transactionId, number: p.number, total: p.total, amount: toCents(p.amountCents), statementId: p.statementId,
        dueAt: toDateOrNull(p.dueAt), referenceMonth: toReferenceMonth(p.referenceMonth),
      })),
      bills: bills.map((c) => ({
        id: c.id, description: c.description, amount: toCents(c.amountCents), recurrence: c.recurrence,
        dueDay: c.dueDay, dueMonth: c.dueMonth, start: toDate(c.start), end: toDateOrNull(c.end),
        changes: billChanges.filter((m) => m.billId === c.id).map((m) => ({ from: toReferenceMonth(m.fromMonth), amount: toCents(m.amountCents), dueDay: m.dueDay })),
      })),
      incomes: incomes.map((r) => ({
        id: r.id, description: r.description, type: r.type, amount: toCentsOrNull(r.amountCents), floor: toCentsOrNull(r.floorCents), day: r.day,
        referenceMonth: toReferenceMonthOrNull(r.referenceMonth), start: toDate(r.start), end: toDateOrNull(r.end),
      })),
      receivables: receivables.map((a) => ({
        id: a.id, transactionId: a.transactionId, amount: toCentsOrNull(a.amountCents), combinedDate: toDateOrNull(a.combinedDate), paidOffAt: toDateOrNull(a.paidOffAt),
      })),
      debts: debts.map((d) => ({
        id: d.id, description: d.creditor, rate: toPpmOrNull(d.monthlyRatePpm), plannedPayment: toCentsOrNull(d.plannedPaymentCents),
        dueDay: d.dueDay, priority: d.priority, paidOffAt: toDateOrNull(d.paidOffAt),
      })),
    };
    return { snapshot, dataVersion: user?.version ?? 0 };
  }
}
