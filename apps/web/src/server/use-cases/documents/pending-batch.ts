import type { UserClaims } from '../../ports/db-transaction-executor';
import type { BatchReadDependencies } from './assign-payment-method';
import { describeProposal } from './batch-items';
import type { ItemBatch } from './process-document';

/** The review left halfway (a reload loses the screen, not the proposals). */
export async function pendingBatch(
  dep: Omit<BatchReadDependencies, 'snapshot'>,
  claims: UserClaims,
): Promise<{ batchId: string; items: ItemBatch[] } | null> {
  return dep.executor.withUserDbTransaction(claims, async (tx) => {
    const batchId = await dep.batches.pendingId(tx);
    if (batchId === null) return null;
    const lines = (await dep.batches.batchProposals(tx, batchId)) ?? [];
    return { batchId, items: lines.filter((l) => l.status === 'pending').map(describeProposal) };
  });
}
