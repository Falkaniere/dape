import { and, eq, isNull } from 'drizzle-orm';
import type { Snapshot } from '@dape/core';
import type { Tx } from '../../ports/executor-transactional';
import type { RepositorySnapshot } from '../../ports/repository-snapshot';
import { drizzleOf } from './with-user-transaction';
import {
  forCents, forCentsOrNull, forPeriod, forPeriodOrNull, forDate, forDateOrNull, forPpmOrNull,
} from './converters';
import * as t from './schema';

/** Reads the transaction user's complete snapshot. RLS guarantees the scope; only current entries and active registries. */
export class RepositorySnapshotDrizzle implements RepositorySnapshot {
  async versionData(tx: Tx): Promise<number> {
    const [u] = await drizzleOf(tx).select({ version: t.users.versionData }).from(t.users);
    return u?.version ?? 0;
  }

  async load(tx: Tx): Promise<{ snapshot: Snapshot; versionData: number }> {
    const db = drizzleOf(tx);

    const [user] = await db.select({ version: t.users.versionData }).from(t.users);
    const accounts = await db.select().from(t.accounts).where(isNull(t.accounts.archivedAt));
    const balances = await db.select().from(t.balancesProvided);
    const cards = await db.select().from(t.cards);
    const invoices = await db.select().from(t.invoices);
    const entries = await db.select().from(t.entries).where(isNull(t.entries.undoneAt));
    const installments = await db
      .select({ p: t.installments })
      .from(t.installments)
      .innerJoin(t.entries, and(eq(t.installments.userId, t.entries.userId), eq(t.installments.entryId, t.entries.id)))
      .where(isNull(t.entries.undoneAt));
    const commitments = await db.select().from(t.commitments).where(isNull(t.commitments.archivedAt));
    const incomes = await db.select().from(t.incomes).where(isNull(t.incomes.archivedAt));
    const receivable = await db.select().from(t.receivable);
    const debts = await db.select().from(t.debts);

    const snapshot: Snapshot = {
      accounts: accounts.map((c) => ({ id: c.id, name: c.name, type: c.type, entersInCash: c.entersInCash, entersInPosition: c.entersInPosition })),
      balancesProvided: balances.map((s) => ({ accountId: s.accountId, debtId: s.debtId, date: forDate(s.date), value: forCents(s.valueCents) })),
      cards: cards.map((c) => ({
        id: c.id, name: c.name, dayClosing: c.dayClosing, dayDueDate: c.dayDueDate, accountPaymentId: c.accountPaymentId,
      })),
      invoices: invoices.map((f) => ({
        id: f.id, cardId: f.cardId, period: forPeriod(f.period), closesAt: forDate(f.closesAt),
        dueAt: forDate(f.dueAt), totalProvided: forCentsOrNull(f.totalProvidedCents),
      })),
      entries: entries.map((l) => ({
        id: l.id, type: l.type, value: forCents(l.valueCents), valueTotal: forCents(l.valueTotalCents),
        date: forDate(l.date), accountId: l.accountId, cardId: l.cardId, accountDestinationId: l.accountDestinationId, invoiceId: l.invoiceId,
        debtId: l.debtId, commitmentId: l.commitmentId, period: forPeriodOrNull(l.period), incomeId: l.incomeId,
        receivableId: l.receivableId, reversesId: l.reversesId, nInstallments: l.installments, source: l.source, idExternal: l.idExternal,
        description: l.description,
      })),
      installments: installments.map(({ p }) => ({
        entryId: p.entryId, number: p.number, total: p.total, value: forCents(p.valueCents), invoiceId: p.invoiceId,
        dueAt: forDateOrNull(p.dueAt), period: forPeriod(p.period),
      })),
      commitments: commitments.map((c) => ({
        id: c.id, description: c.description, value: forCents(c.valueCents), recurrence: c.recurrence,
        dayDueDate: c.dayDueDate, monthDueDate: c.monthDueDate, start: forDate(c.start), end: forDateOrNull(c.end),
      })),
      incomes: incomes.map((r) => ({
        id: r.id, type: r.type, value: forCentsOrNull(r.valueCents), floor: forCentsOrNull(r.floorCents), day: r.day,
        period: forPeriodOrNull(r.period), start: forDate(r.start), end: forDateOrNull(r.end),
      })),
      receivable: receivable.map((a) => ({
        id: a.id, value: forCentsOrNull(a.valueCents), dateCombined: forDateOrNull(a.dateCombined), settledAt: forDateOrNull(a.settledAt),
      })),
      debts: debts.map((d) => ({
        id: d.id, description: d.creditor, rate: forPpmOrNull(d.rateMonthlyPpm), paymentPlanned: forCentsOrNull(d.paymentPlannedCents),
        dayDueDate: d.dayDueDate, priority: d.priority, settledAt: forDateOrNull(d.settledAt),
      })),
    };
    return { snapshot, versionData: user?.version ?? 0 };
  }
}
