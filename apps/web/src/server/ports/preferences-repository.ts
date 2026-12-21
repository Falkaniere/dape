import type { Cents, CivilDate } from '@dape/core';
import type { Tx } from './db-transaction-executor';

export interface Preferences {
  surplusStrategy: 'avalanche' | 'manual_order';
  dailySpending: Cents;
  targetDate: CivilDate | null;
}

export interface PreferencesRepository {
  load(tx: Tx): Promise<Preferences>;
  save(tx: Tx, changes: Partial<Preferences>): Promise<void>;
}
