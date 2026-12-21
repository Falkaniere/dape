import type { Tx } from './db-transaction-executor';

export interface BatchProposal {
  id: string;
  status: 'pending' | 'confirmed' | 'discarded' | 'expired';
  missingFields: string[];
  hasDuplicateSuspicion: boolean;
}

/** Batch = the proposals extracted from one document. Deciding the batch schedules the file's deletion (24 h). */
export interface BatchesRepository {
  create(tx: Tx, batch: { id: string; documentId: string; source: 'photo' | 'pdf' }): Promise<void>;
  /** The batch's proposals, only for the transaction's user. Nonexistent batch (or another user's) → `null`. */
  batchProposals(tx: Tx, batchId: string): Promise<BatchProposal[] | null>;
  discard(tx: Tx, proposalIds: readonly string[]): Promise<void>;
  /** Marks the batch as decided and the document to be deleted at `deleteDocumentAt`. */
  decide(tx: Tx, batchId: string, when: Date, deleteDocumentAt: Date): Promise<void>;
}
