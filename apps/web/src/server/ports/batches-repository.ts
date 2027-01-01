import type { Cents, CivilDate } from '@dape/core';
import type { Tx } from './db-transaction-executor';

export type DocumentSource = 'photo' | 'pdf' | 'spreadsheet';

/** What the reading said about the whole document. */
export interface BatchDetails {
  source: DocumentSource;
  /** null: the document has no total to check against. */
  documentTotal: Cents | null;
  /** Balance of the previous statement minus its payments, when both are printed. */
  carried: Cents;
  warnings: string[];
}

export interface BatchProposal {
  id: string;
  status: 'pending' | 'confirmed' | 'discarded' | 'expired';
  missingFields: string[];
  hasDuplicateSuspicion: boolean;
  /** The recorded transaction it may repeat. */
  similar?: { id: string; description: string; date: CivilDate } | null;
  data: unknown;
}

/** Batch = the proposals extracted from one document. Deciding the batch schedules the file's deletion (24 h). */
export interface BatchesRepository {
  create(tx: Tx, batch: BatchDetails & { id: string; documentId: string }): Promise<void>;
  /** The batch's proposals, only for the transaction's user. Nonexistent batch (or another user's) → `null`. */
  batchProposals(tx: Tx, batchId: string): Promise<BatchProposal[] | null>;
  /** Nonexistent batch (or another user's) → `null`. */
  details(tx: Tx, batchId: string): Promise<BatchDetails | null>;
  /** The latest card statement batch still waiting for a decision, if any. */
  pendingId(tx: Tx): Promise<string | null>;
  /** Every card statement batch still waiting for a decision, in the order they were read. */
  pendingStatementIds(tx: Tx): Promise<string[]>;
  /** Rewrites a pending proposal of the user. */
  updateProposal(tx: Tx, id: string, data: unknown, missingFields: readonly string[], suspectedDuplicateOf: string | null): Promise<void>;
  discard(tx: Tx, proposalIds: readonly string[]): Promise<void>;
  /** Marks the batch as decided and the document to be deleted at `deleteDocumentAt`. */
  decide(tx: Tx, batchId: string, when: Date, deleteDocumentAt: Date): Promise<void>;
}

/** A batch can be reopened while its proposals have not expired and none was confirmed. Confirmed lines are undone one by one. */
export interface BatchReopenRepository {
  /** The latest batch read from this document that can still be reviewed, if any. */
  reopenableId(tx: Tx, documentId: string): Promise<string | null>;
  /** The latest card statement batch read from this document with something recorded, if any. */
  recordedId(tx: Tx, documentId: string): Promise<string | null>;
  /** Discarded proposals become pending again. `false` when the batch is not the user's or cannot be reopened. Idempotent. */
  reopen(tx: Tx, batchId: string): Promise<boolean>;
}
