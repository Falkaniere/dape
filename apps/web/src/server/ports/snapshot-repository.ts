import type { Snapshot } from '@dape/core';
import type { Tx } from './db-transaction-executor';

export interface ReaderSnapshot {
  /** Snapshot of the transaction user's data (current transactions only) and the `data_version` that describes it. */
  load(tx: Tx): Promise<{ snapshot: Snapshot; dataVersion: number }>;
}

export interface SnapshotRepository extends ReaderSnapshot {
  /** Only the `data_version` (cheap): basis of the ETag, without loading the snapshot. */
  dataVersion(tx: Tx): Promise<number>;
}
