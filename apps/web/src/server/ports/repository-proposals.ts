import type { Tx } from './executor-transactional';

export interface NewProposal {
  id: string;
  data: unknown;
  fieldsMissing: string[];
  suspiciousDuplicateOf: string | null;
  batchId?: string | null;
  messageId?: string | null;
}

export interface ProposalBlocked {
  id: string;
  status: 'pending' | 'confirmed' | 'discarded' | 'expired';
  data: unknown;
  fieldsMissing: string[];
  entryId: string | null;
}

export interface ProposalPersistence {
  /** Saves the proposal as `pending`: it does NOT affect the Map until confirmed. The owner comes from the transaction. */
  insert(tx: Tx, proposal: NewProposal): Promise<void>;
}

export interface RepositoryProposals extends ProposalPersistence {
  /** `select … for update`: serializes concurrent confirmations of the same proposal. */
  block(tx: Tx, id: string): Promise<ProposalBlocked | null>;
  markConfirmed(tx: Tx, id: string, entryId: string): Promise<void>;
  /** Pending `receivable` proposals linked to the entry's proposal. */
  siblingsReceivable(tx: Tx, proposalId: string): Promise<{ id: string; data: unknown }[]>;
}
