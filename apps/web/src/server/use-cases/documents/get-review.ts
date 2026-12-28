import type { UserClaims } from '../../ports/db-transaction-executor';
import type { BatchReadDependencies } from './assign-payment-method';
import { readBatchView } from './batch-view';
import type { BatchView } from './batch-view';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The review of a document as it stands, to open or resume it. null when it is not the user's; without lines, it was already decided. */
export async function getReview(dep: Omit<BatchReadDependencies, 'snapshot'>, claims: UserClaims, batchId: string): Promise<BatchView | null> {
  if (!UUID.test(batchId)) return null;
  return dep.executor.withUserDbTransaction(claims, (tx) => readBatchView(dep.batches, tx, batchId));
}
