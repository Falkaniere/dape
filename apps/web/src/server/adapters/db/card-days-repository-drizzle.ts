import { and, eq, sql } from 'drizzle-orm';
import type { CardDaysChange, CardDaysRepository } from '../../ports/card-days-repository';
import type { Tx } from '../../ports/db-transaction-executor';
import * as t from './schema';
import { drizzleOf } from './with-user-db-transaction';

export class CardDaysRepositoryDrizzle implements CardDaysRepository {
  async printedOn(tx: Tx, cardId: string): Promise<ReadonlySet<string>> {
    const rows = await drizzleOf(tx).select({ id: t.transactions.id }).from(t.transactions)
      .innerJoin(t.proposals, eq(t.proposals.id, t.transactions.proposalId))
      .where(and(eq(t.transactions.cardId, cardId), eq(t.transactions.source, 'photo'), sql`${t.proposals.data} ->> 'statementMonth' is not null`));
    return new Set(rows.map((r) => r.id));
  }

  async correct(tx: Tx, { cardId, days, statements, moves, newStatements }: CardDaysChange): Promise<void> {
    const db = drizzleOf(tx);
    await db.update(t.cards).set(days).where(eq(t.cards.id, cardId));
    for (const { id, closesAt, dueAt } of statements) await db.update(t.statements).set({ closesAt, dueAt }).where(eq(t.statements.id, id));
    if (newStatements.length > 0) {
      await db.insert(t.statements).values(newStatements.map((f) => ({ ...f, referenceMonth: `${f.referenceMonth}-01` })) as never);
    }
    const stored = await db.select({ id: t.statements.id, month: t.statements.referenceMonth }).from(t.statements).where(eq(t.statements.cardId, cardId));
    const idOf = new Map(stored.map((f) => [f.month, f.id]));
    // One update per month, not one per installment: a card can have hundreds of them.
    for (const referenceMonth of new Set(moves.map((m) => m.referenceMonth))) {
      const month = `${referenceMonth}-01`;
      const statementId = idOf.get(month);
      if (statementId === undefined) throw new Error('The statement of a moved installment is missing');
      const ofMonth = moves.filter((m) => m.referenceMonth === referenceMonth).map((m) => sql`(${m.transactionId}::uuid, ${m.number}::int)`);
      await db.update(t.installments).set({ referenceMonth: month, statementId })
        .where(sql`(${t.installments.transactionId}, ${t.installments.number}) in (${sql.join(ofMonth, sql`, `)})`);
    }
  }
}
