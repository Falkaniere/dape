import type { BatchReopenRepository, BatchesRepository } from '../../ports/batches-repository';
import type { DbTransactionExecutor, UserClaims } from '../../ports/db-transaction-executor';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import type { ProposalData } from '../../validation/transaction-input';
import { pairSuspicion } from '../proposals/find-suspicions';
import type { BatchItemsResult } from './assign-payment-method';
import { readBatchView } from './batch-view';

export interface ReopenDependencies {
  executor: DbTransactionExecutor;
  batches: BatchReopenRepository & Pick<BatchesRepository, 'batchProposals' | 'details' | 'updateProposal'>;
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
      const taken = new Set<string>();
      for (const line of lines.filter((l) => l.status === 'pending')) {
        const duplicateOf = pairSuspicion(line.data as ProposalData, snapshot, taken);
        if (duplicateOf !== null || line.hasDuplicateSuspicion) await dep.batches.updateProposal(tx, line.id, line.data, line.missingFields, duplicateOf);
      }
      const view = await readBatchView(dep.batches, tx, batchId);
      return view === null ? { type: 'not_found' } : { type: 'batch', ...view };
    },
    { write: true },
  );
}
