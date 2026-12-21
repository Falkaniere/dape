import type { Tx } from './executor-transactional';

export interface BatchProposal {
  id: string;
  status: 'pending' | 'confirmed' | 'discarded' | 'expired';
  fieldsMissing: string[];
  duplicateHasSuspicious: boolean;
}

/** Batch = the proposals extracted from a document. Deciding the batch schedules the file's deletion (24 h). */
export interface RepositoryBatches {
  create(tx: Tx, batch: { id: string; documentId: string; source: 'photo' | 'pdf' }): Promise<void>;
  /** The batch's proposals, only for the transaction's user. Nonexistent batch (or another user's) → `null`. */
  batchProposals(tx: Tx, batchId: string): Promise<BatchProposal[] | null>;
  discard(tx: Tx, proposalIds: readonly string[]): Promise<void>;
  /** Marks the batch as decided and the document for deletion at `deleteDocumentAt`. */
  decide(tx: Tx, batchId: string, when: Date, eraseDocumentAt: Date): Promise<void>;
}
