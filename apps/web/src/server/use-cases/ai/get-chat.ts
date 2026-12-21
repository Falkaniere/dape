import type { Tx } from '../../ports/executor-transactional';
import type { RepositoryChats } from '../../ports/repository-chats';
import type { SnapshotReader } from '../../ports/repository-snapshot';
import { proposalCard } from './proposal-card';
import type { ProposalCard } from './proposal-card';

export const MESSAGES_IN_SCREEN = 50;

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  cards: ProposalCard[];
}

/** Recent messages with the proposal cards, read from the database. No chat yet → empty list. */
export async function getChat(
  dep: { chats: RepositoryChats; snapshot: SnapshotReader },
  tx: Tx,
  newId: string,
): Promise<{ messages: ChatMessage[]; methods: { id: string; name: string; type: 'account' | 'card' }[] }> {
  const { snapshot } = await dep.snapshot.load(tx);
  const methods = [
    ...snapshot.accounts.map((c) => ({ id: c.id, name: c.name, type: 'account' as const })),
    ...snapshot.cards.map((c) => ({ id: c.id, name: c.name, type: 'card' as const })),
  ];
  const chatId = await dep.chats.chatCurrent(tx, newId);
  const messages = await dep.chats.last(tx, chatId, MESSAGES_IN_SCREEN);
  const proposals = await dep.chats.messagesProposals(tx, messages.map((m) => m.id));
  const names = new Map(methods.map((m) => [m.id, m.name]));
  const cards = proposals.flatMap((p) => proposalCard(p, names) ?? []);
  return { methods, messages: messages.map((m) => ({ ...m, cards: cards.filter((c) => c.messageId === m.id) })) };
}
