import type { Snapshot } from '@dape/core';
import type { Tx } from './executor-transactional';

export interface SnapshotReader {
  /** Snapshot of the transaction user's data (current entries only) and the `version_data` that describes it. */
  load(tx: Tx): Promise<{ snapshot: Snapshot; versionData: number }>;
}

export interface RepositorySnapshot extends SnapshotReader {
  /** Only the `version_data` (cheap): basis of the ETag, without loading the snapshot. */
  versionData(tx: Tx): Promise<number>;
}
