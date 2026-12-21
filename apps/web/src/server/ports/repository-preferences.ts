import type { Cents, DateCivil } from '@dape/core';
import type { Tx } from './executor-transactional';

export interface Preferences {
  strategySurplus: 'avalanche' | 'manual_order';
  spendingDaily: Cents;
  dateTarget: DateCivil | null;
}

export interface RepositoryPreferences {
  load(tx: Tx): Promise<Preferences>;
  save(tx: Tx, changes: Partial<Preferences>): Promise<void>;
}
