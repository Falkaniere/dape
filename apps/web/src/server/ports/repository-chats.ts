import type { Tx } from './executor-transactional';

export type MessageRole = 'user' | 'assistant' | 'system';

export interface MessageSaved {
  id: string;
  role: MessageRole;
  text: string;
}

export interface ChatProposal {
  id: string;
  messageId: string;
  status: 'pending' | 'confirmed' | 'discarded' | 'expired';
  data: unknown;
  entryId: string | null;
}

/** The transaction user's chat. Messages are plain text (90-day retention in the database). */
export interface RepositoryChats {
  /** The most recent chat or a new one (with the given id). */
  chatCurrent(tx: Tx, idSeNew: string): Promise<string>;
  add(tx: Tx, message: MessageSaved & { chatId: string }): Promise<void>;
  /** The last `n` messages in chronological order. */
  last(tx: Tx, chatId: string, n: number): Promise<MessageSaved[]>;
  /** Proposals linked to the given messages (the card is drawn from the database). */
  messagesProposals(tx: Tx, messageIds: readonly string[]): Promise<ChatProposal[]>;
}
