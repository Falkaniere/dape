import type { ReferenceMonth } from '@dape/core';
import type { BatchDetails, BatchProposal, BatchesRepository } from '../../ports/batches-repository';
import type { Tx } from '../../ports/db-transaction-executor';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import type { ProposalData } from '../../validation/transaction-input';
import { describeBatch } from './batch-items';
import type { ItemBatch } from './batch-items';
import { offerRegistry } from './batch-registry';

/** Everything the review screen needs, read from the database: a reload or a later visit shows the same. */
export interface BatchView extends BatchDetails {
  batchId: string;
  /** Month the card statement is due; null when the document is something else. */
  statementMonth: ReferenceMonth | null;
  items: ItemBatch[];
}

/** `lines`: given when they were just rewritten and are fresher than the stored ones. */
export async function readBatchView(
  { batches, snapshot }: { batches: Pick<BatchesRepository, 'details' | 'batchProposals'>; snapshot: ReaderSnapshot }, tx: Tx, batchId: string, lines?: readonly BatchProposal[],
): Promise<BatchView | null> {
  const details = await batches.details(tx, batchId);
  const stored = lines ?? (await batches.batchProposals(tx, batchId));
  if (details === null || stored === null) return null;
  const pending = stored.filter((l) => l.status === 'pending');
  const statementMonth = pending.map((l) => (l.data as ProposalData).statementMonth).find((m) => m !== null) ?? null;
  return { batchId, ...details, statementMonth: statementMonth as ReferenceMonth | null, items: describeBatch(pending, offerRegistry(pending, (await snapshot.load(tx)).snapshot)) };
}
