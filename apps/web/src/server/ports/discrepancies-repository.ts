import type { Cents, ReferenceMonth } from '@dape/core';
import type { Tx } from './db-transaction-executor';

export interface NewDiscrepancy {
  id: string;
  batchId: string;
  cardId: string | null;
  referenceMonth: ReferenceMonth | null;
  /** Document total minus what was recorded; never zero. */
  amount: Cents;
}

export type DiscrepancyStatus = 'pending' | 'resolved';

export interface Discrepancy extends Omit<NewDiscrepancy, 'batchId'> {
  cardName: string | null;
}

/** What a document says and the recorded lines do not explain. The amount never changes: it is solved, not adjusted. */
export interface DiscrepanciesRepository {
  /** One per batch: keeping it again changes nothing. */
  insert(tx: Tx, discrepancy: NewDiscrepancy): Promise<void>;
  pending(tx: Tx): Promise<Discrepancy[]>;
  /** `false` when it is not the user's. */
  setStatus(tx: Tx, id: string, status: DiscrepancyStatus): Promise<boolean>;
}
