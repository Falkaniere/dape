import type { Snapshot } from '@dape/core';
import { categoryOptions } from '@/categories';
import type { CategoryOption } from '@/categories';

/** The fixed categories and the ones the user created, in a ceiling or in a transaction. */
export function categoryOptionsOf(snapshot: Pick<Snapshot, 'transactions'>, ceilings: readonly { category: string }[]): CategoryOption[] {
  return categoryOptions([...ceilings.map((x) => x.category), ...snapshot.transactions.flatMap((t) => (t.category === null ? [] : [t.category]))]);
}
