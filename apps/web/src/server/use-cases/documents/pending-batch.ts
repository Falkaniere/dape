import type { ReferenceMonth } from '@dape/core';
import type { UserClaims } from '../../ports/db-transaction-executor';
import type { BatchReadDependencies } from './assign-payment-method';
import { readBatchView } from './batch-view';
import type { BatchView } from './batch-view';

export type PendingStatement = BatchView & { statementMonth: ReferenceMonth };

/** The card statements left without a decision, the oldest statement first: installments are only recognized in that order. */
export async function pendingStatements(dep: BatchReadDependencies, claims: UserClaims): Promise<PendingStatement[]> {
  return dep.executor.withUserDbTransaction(claims, async (tx) => {
    const views: PendingStatement[] = [];
    for (const id of await dep.batches.pendingStatementIds(tx)) {
      const view = await readBatchView(dep, tx, id);
      if (view !== null && view.statementMonth !== null) views.push({ ...view, statementMonth: view.statementMonth });
    }
    return views.sort((a, b) => (a.statementMonth < b.statementMonth ? -1 : 1));
  });
}

/** The review left halfway (a reload loses the screen, not the proposals). */
export async function pendingBatch(
  dep: BatchReadDependencies,
  claims: UserClaims,
): Promise<BatchView | null> {
  return dep.executor.withUserDbTransaction(claims, async (tx) => {
    const batchId = await dep.batches.pendingId(tx);
    return batchId === null ? null : readBatchView(dep, tx, batchId);
  });
}
