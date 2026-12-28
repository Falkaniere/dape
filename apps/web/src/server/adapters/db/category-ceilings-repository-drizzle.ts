import type { Tx } from '../../ports/db-transaction-executor';
import type { CategoryCeiling, CategoryCeilingsRepository } from '../../ports/category-ceilings-repository';
import { toCentsOrNull } from './converters';
import * as t from './schema';
import { drizzleOf } from './with-user-db-transaction';

export class CategoryCeilingsRepositoryDrizzle implements CategoryCeilingsRepository {
  async load(tx: Tx): Promise<CategoryCeiling[]> {
    const rows = await drizzleOf(tx).select().from(t.categoryCeilings).orderBy(t.categoryCeilings.createdAt);
    return rows.map((r) => ({ category: r.category, amount: toCentsOrNull(r.amountCents) }));
  }

  async save(tx: Tx, { newId, category, amount }: CategoryCeiling & { newId: string }): Promise<void> {
    const amountCents = amount === null ? null : BigInt(amount);
    await drizzleOf(tx).insert(t.categoryCeilings).values({ id: newId, category, amountCents } as never)
      .onConflictDoUpdate({ target: [t.categoryCeilings.userId, t.categoryCeilings.category], set: { amountCents } });
  }
}
