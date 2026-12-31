import type { BillChange } from '@dape/core';
import type { Tx } from './db-transaction-executor';

export interface NewBillChange extends BillChange {
  id: string;
  billId: string;
}

export interface BillChangesRepository {
  rename(tx: Tx, billId: string, description: string): Promise<void>;
  /** Adds the change; the ones recorded before stay. */
  insert(tx: Tx, change: NewBillChange): Promise<void>;
}
