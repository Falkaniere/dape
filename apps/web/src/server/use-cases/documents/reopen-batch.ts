import type { BatchReopenRepository, BatchesRepository } from '../../ports/batches-repository';
import type { DbTransactionExecutor, UserClaims } from '../../ports/db-transaction-executor';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import type { ProposalData } from '../../validation/transaction-input';
import { findSuspicions } from '../proposals/find-suspicions';
import type { BatchItemsResult } from './assign-payment-method';
import { describeProposal } from './batch-items';
import type { ItemBatch } from './process-document';

export interface ReopenDependencies {
  executor: DbTransactionExecutor;
  batches: BatchReopenRepository & Pick<BatchesRepository, 'batchProposals' | 'updateProposal'>;
  snapshot: ReaderSnapshot;
}

/**
 * Undoes a discard (or resumes a review left halfway) without reading the document again.
 * Duplicates are checked again: something may have been recorded by hand in the meantime.
 * The file keeps its deletion date, because the review only needs the stored proposals.
 */
export async function reopenBatch(dep: ReopenDependencies, claims: UserClaims, batchId: string): Promise<BatchItemsResult> {
  return dep.executor.withUserDbTransaction(
    claims,
    async (tx): Promise<BatchItemsResult> => {
      if (!(await dep.batches.reopen(tx, batchId))) return { type: 'not_found' };
      const lines = (await dep.batches.batchProposals(tx, batchId)) ?? [];
      const { snapshot } = await dep.snapshot.load(tx);
      const items: ItemBatch[] = [];
      for (const line of lines.filter((l) => l.status === 'pending')) {
        const duplicateOf = findSuspicions(line.data as ProposalData, snapshot)[0]?.transactionId ?? null;
        if (duplicateOf !== null || line.hasDuplicateSuspicion) await dep.batches.updateProposal(tx, line.id, line.data, line.missingFields, duplicateOf);
        items.push(describeProposal({ ...line, hasDuplicateSuspicion: duplicateOf !== null }));
      }
      return { type: 'batch', batchId, items };
    },
    { write: true },
  );
}
