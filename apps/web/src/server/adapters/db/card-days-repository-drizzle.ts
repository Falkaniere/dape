import { and, eq } from 'drizzle-orm';
import type { CardDaysChange, CardDaysRepository } from '../../ports/card-days-repository';
import type { Tx } from '../../ports/db-transaction-executor';
import * as t from './schema';
import { drizzleOf } from './with-user-db-transaction';

export class CardDaysRepositoryDrizzle implements CardDaysRepository {
  async correct(tx: Tx, { cardId, days, statements, moves, newStatements }: CardDaysChange): Promise<void> {
    const db = drizzleOf(tx);
    await db.update(t.cards).set(days).where(eq(t.cards.id, cardId));
    for (const { id, closesAt, dueAt } of statements) await db.update(t.statements).set({ closesAt, dueAt }).where(eq(t.statements.id, id));
    if (newStatements.length > 0) {
      await db.insert(t.statements).values(newStatements.map((f) => ({ ...f, referenceMonth: `${f.referenceMonth}-01` })) as never);
    }
    const stored = await db.select({ id: t.statements.id, month: t.statements.referenceMonth }).from(t.statements).where(eq(t.statements.cardId, cardId));
    const idOf = new Map(stored.map((f) => [f.month, f.id]));
    for (const { transactionId, number, referenceMonth } of moves) {
      const month = `${referenceMonth}-01`;
      await db.update(t.installments).set({ referenceMonth: month, statementId: idOf.get(month) ?? null })
        .where(and(eq(t.installments.transactionId, transactionId), eq(t.installments.number, number)));
    }
  }
}
