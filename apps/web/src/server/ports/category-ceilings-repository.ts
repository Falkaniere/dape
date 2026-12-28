import type { Cents } from '@dape/core';
import type { Tx } from './db-transaction-executor';

export interface CategoryCeiling {
  category: string;
  /** null: the category exists and has no ceiling. */
  amount: Cents | null;
}

export interface CategoryCeilingsRepository {
  load(tx: Tx): Promise<CategoryCeiling[]>;
  /** One ceiling per category: saving again replaces the amount. */
  save(tx: Tx, ceiling: CategoryCeiling & { newId: string }): Promise<void>;
}
