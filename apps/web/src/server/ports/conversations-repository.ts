import type { Tx } from './db-transaction-executor';

export type MessageRole = 'user' | 'assistant' | 'system';

export interface StoredMessage {
  id: string;
  role: MessageRole;
  text: string;
}

export interface ConversationProposal {
  id: string;
  messageId: string;
  status: 'pending' | 'confirmed' | 'discarded' | 'expired';
  data: unknown;
  /** Fields the app could not read from the message. */
  missingFields: string[];
  transactionId: string | null;
}

/** The transaction user's conversation. Messages are plain text (90-day retention in the database). */
export interface ConversationsRepository {
  /** The most recent conversation or a new one (with the given id). */
  currentConversation(tx: Tx, idIfNew: string): Promise<string>;
  add(tx: Tx, message: StoredMessage & { conversationId: string }): Promise<void>;
  /** The last `n` messages in chronological order. */
  last(tx: Tx, conversationId: string, n: number): Promise<StoredMessage[]>;
  /** Proposals tied to the given messages (the card is drawn from the database). */
  messagesProposals(tx: Tx, messageIds: readonly string[]): Promise<ConversationProposal[]>;
}
