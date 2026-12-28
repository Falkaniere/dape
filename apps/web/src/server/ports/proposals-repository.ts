import type { Tx } from './db-transaction-executor';

export interface NewProposal {
  id: string;
  data: unknown;
  missingFields: string[];
  suspectedDuplicateOf: string | null;
  batchId?: string | null;
  messageId?: string | null;
}

export interface LockedProposal {
  id: string;
  status: 'pending' | 'confirmed' | 'discarded' | 'expired';
  data: unknown;
  missingFields: string[];
  transactionId: string | null;
}

export interface ProposalPersistence {
  /** Stores the proposal as `pending`: it does NOT affect the projection until confirmed. The owner comes from the transaction. */
  insert(tx: Tx, proposal: NewProposal): Promise<void>;
}

export interface ProposalsRepository extends ProposalPersistence {
  /** `select … for update`: serializes concurrent confirmations of the same proposal. */
  lock(tx: Tx, id: string): Promise<LockedProposal | null>;
  markConfirmed(tx: Tx, id: string, transactionId: string): Promise<void>;
  /** Takes proposals out of play without deleting them; they can no longer be confirmed. */
  discard(tx: Tx, ids: readonly string[]): Promise<void>;
  /** Pending `receivables` proposals tied to the transaction's proposal. */
  siblingReceivables(tx: Tx, proposalId: string): Promise<{ id: string; data: unknown }[]>;
}
