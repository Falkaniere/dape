import { and, eq, isNull } from 'drizzle-orm';
import type { Tx } from '../../ports/db-transaction-executor';
import type { NewStatement, NewInstallment, NewTransaction, TransactionsRepository, ResultUndo } from '../../ports/transactions-repository';
import { drizzleOf } from './with-user-db-transaction';
import * as t from './schema';

export class TransactionsRepositoryDrizzle implements TransactionsRepository {
  async insert(tx: Tx, l: NewTransaction, installments: NewInstallment[], newStatements: NewStatement[]): Promise<void> {
    const db = drizzleOf(tx);
    if (newStatements.length > 0) {
      await db.insert(t.statements).values(
        newStatements.map((f) => ({ id: f.id, cardId: f.cardId, referenceMonth: `${f.referenceMonth}-01`, closesAt: f.closesAt, dueAt: f.dueAt })) as never,
      );
    }
    await db.insert(t.transactions).values({
      id: l.id, type: l.type as never, amountCents: BigInt(l.amount), totalAmountCents: BigInt(l.totalAmount), date: l.date,
      description: l.description, category: l.category, accountId: l.accountId, cardId: l.cardId, destinationAccountId: l.destinationAccountId,
      statementId: l.statementId, debtId: l.debtId, billId: l.billId, incomeId: l.incomeId, receivableId: l.receivableId,
      referenceMonth: l.referenceMonth === null ? null : `${l.referenceMonth}-01`, reversedId: l.reversedId, installments: l.installments,
      interestPpm: l.interestPpm, source: l.source as never, proposalId: l.proposalId, documentId: l.documentId, duplicateOfId: l.duplicateOfId,
    } as never);
    if (installments.length > 0) {
      // A single statement: the sum of the installments is checked at commit.
      await db.insert(t.installments).values(
        installments.map((p) => ({
          id: p.id, transactionId: p.transactionId, number: p.number, total: p.total, amountCents: BigInt(p.amount),
          statementId: p.statementId, dueAt: p.dueAt, referenceMonth: `${p.referenceMonth}-01`,
        })) as never,
      );
    }
  }

  async changeCategory(tx: Tx, id: string, category: string): Promise<boolean> {
    const changed = await drizzleOf(tx).update(t.transactions).set({ category })
      .where(and(eq(t.transactions.id, id), eq(t.transactions.type, 'expense'), isNull(t.transactions.undoneAt))).returning({ id: t.transactions.id });
    return changed.length > 0;
  }

  async undo(tx: Tx, id: string, when: Date): Promise<ResultUndo> {
    const db = drizzleOf(tx);
    const [current] = await db.select({ undoneAt: t.transactions.undoneAt }).from(t.transactions).where(eq(t.transactions.id, id));
    if (!current) return 'not_found';
    if (current.undoneAt !== null) return 'already_undone';
    await db.update(t.transactions).set({ undoneAt: when.toISOString() }).where(eq(t.transactions.id, id));
    return 'undone';
  }

  async setReportedTotal(tx: Tx, statementId: string, total: number | null): Promise<void> {
    await drizzleOf(tx).update(t.statements).set({ reportedTotalCents: total === null ? null : BigInt(total) }).where(eq(t.statements.id, statementId));
  }

  async forgetReportedTotalOf(tx: Tx, transactionId: string): Promise<void> {
    const [paid] = await drizzleOf(tx).select({ statementId: t.transactions.statementId }).from(t.transactions).where(eq(t.transactions.id, transactionId));
    if (paid && paid.statementId !== null) await this.setReportedTotal(tx, paid.statementId, null);
  }

  async findOrCreateCounterpart(tx: Tx, nickname: string, newId: string): Promise<string> {
    const db = drizzleOf(tx);
    const existing = await db.select({ id: t.counterparts.id, nickname: t.counterparts.nickname }).from(t.counterparts);
    const found = existing.find((x) => x.nickname.toLowerCase() === nickname.toLowerCase());
    if (found) return found.id;
    await db.insert(t.counterparts).values({ id: newId, nickname } as never);
    return newId;
  }

  async insertReceivable(tx: Tx, a: { id: string; counterpartId: string; transactionId: string; amount: number | null }): Promise<void> {
    await drizzleOf(tx).insert(t.receivables).values({
      id: a.id, counterpartId: a.counterpartId, transactionId: a.transactionId, amountCents: a.amount === null ? null : BigInt(a.amount),
    } as never);
  }
}
