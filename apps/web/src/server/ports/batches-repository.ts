import type { Tx } from './db-transaction-executor';

export interface BatchProposal {
  id: string;
  status: 'pending' | 'confirmed' | 'discarded' | 'expired';
  missingFields: string[];
  hasDuplicateSuspicion: boolean;
  data: unknown;
}

/** Batch = the proposals extracted from one document. Deciding the batch schedules the file's deletion (24 h). */
export interface BatchesRepository {
  create(tx: Tx, batch: { id: string; documentId: string; source: 'photo' | 'pdf' }): Promise<void>;
  /** The batch's proposals, only for the transaction's user. Nonexistent batch (or another user's) → `null`. */
  batchProposals(tx: Tx, batchId: string): Promise<BatchProposal[] | null>;
  /** The latest card statement batch still waiting for a decision, if any. */
  pendingId(tx: Tx): Promise<string | null>;
  /** Rewrites a pending proposal of the user. */
  updateProposal(tx: Tx, id: string, data: unknown, missingFields: readonly string[], suspectedDuplicateOf: string | null): Promise<void>;
  discard(tx: Tx, proposalIds: readonly string[]): Promise<void>;
  /** Marks the batch as decided and the document to be deleted at `deleteDocumentAt`. */
  decide(tx: Tx, batchId: string, when: Date, deleteDocumentAt: Date): Promise<void>;
}
