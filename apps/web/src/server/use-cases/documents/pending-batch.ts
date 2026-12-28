import type { UserClaims } from '../../ports/db-transaction-executor';
import type { BatchReadDependencies } from './assign-payment-method';
import { readBatchView } from './batch-view';
import type { BatchView } from './batch-view';

/** The review left halfway (a reload loses the screen, not the proposals). */
export async function pendingBatch(
  dep: Omit<BatchReadDependencies, 'snapshot'>,
  claims: UserClaims,
): Promise<BatchView | null> {
  return dep.executor.withUserDbTransaction(claims, async (tx) => {
    const batchId = await dep.batches.pendingId(tx);
    return batchId === null ? null : readBatchView(dep.batches, tx, batchId);
  });
}
