import { eq } from 'drizzle-orm';
import type { Tx } from '../../ports/db-transaction-executor';
import type { DiscrepanciesRepository, Discrepancy, DiscrepancyStatus, NewDiscrepancy } from '../../ports/discrepancies-repository';
import { toCents, toReferenceMonthOrNull } from './converters';
import * as t from './schema';
import { drizzleOf } from './with-user-db-transaction';

export class DiscrepanciesRepositoryDrizzle implements DiscrepanciesRepository {
  async insert(tx: Tx, { id, batchId, cardId, referenceMonth, amount }: NewDiscrepancy): Promise<void> {
    await drizzleOf(tx).insert(t.discrepancies)
      .values({ id, batchId, cardId, referenceMonth: referenceMonth === null ? null : `${referenceMonth}-01`, amountCents: BigInt(amount) } as never)
      .onConflictDoNothing();
  }

  async pending(tx: Tx): Promise<Discrepancy[]> {
    const rows = await drizzleOf(tx).select({ d: t.discrepancies, cardName: t.cards.name }).from(t.discrepancies)
      .leftJoin(t.cards, eq(t.cards.id, t.discrepancies.cardId))
      .where(eq(t.discrepancies.status, 'pending')).orderBy(t.discrepancies.createdAt);
    return rows.map(({ d, cardName }) => ({
      id: d.id, cardId: d.cardId, cardName, referenceMonth: toReferenceMonthOrNull(d.referenceMonth), amount: toCents(d.amountCents),
    }));
  }

  async setStatus(tx: Tx, id: string, status: DiscrepancyStatus): Promise<boolean> {
    const rows = await drizzleOf(tx).update(t.discrepancies).set({ status }).where(eq(t.discrepancies.id, id)).returning({ id: t.discrepancies.id });
    return rows.length > 0;
  }
}
