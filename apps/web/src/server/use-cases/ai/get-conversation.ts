import { OUTLOOK_MONTHS, paceEstimates } from '@dape/core';
import type { Cents, ReferenceMonth } from '@dape/core';
import { categoryOptions } from '@/categories';
import type { CategoryOption } from '@/categories';
import type { CategoryCeilingsRepository } from '../../ports/category-ceilings-repository';
import type { Clock } from '../../ports/clock';
import type { Tx } from '../../ports/db-transaction-executor';
import type { ConversationsRepository } from '../../ports/conversations-repository';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import { getNow } from '../get-now';
import { buildProposalCard } from './proposal-card';
import type { ProposalCardData } from './proposal-card';

export const MESSAGES_ON_SCREEN = 50;

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  cards: ProposalCardData[];
}

export interface Conversation {
  messages: ConversationMessage[];
  paymentMethods: { id: string; name: string; type: 'account' | 'card' }[];
  /** How much still fits in the open statement, as in Agora: negative above the ceiling, null while it cannot be calculated. */
  left: Cents | null;
  /** Month of that statement. */
  dueMonth: ReferenceMonth | null;
  categoryOptions: CategoryOption[];
}

export interface ConversationDependencies {
  conversations: ConversationsRepository;
  snapshot: ReaderSnapshot;
  ceilings: Pick<CategoryCeilingsRepository, 'load'>;
  clock: Clock;
}

/** Recent messages with the proposal cards, read from the database. No conversation yet → empty list. */
export async function getConversation(dep: ConversationDependencies, tx: Tx, newId: string): Promise<Conversation> {
  const { snapshot } = await dep.snapshot.load(tx);
  const ceilings = await dep.ceilings.load(tx);
  const today = dep.clock.today();
  const paymentMethods = [
    ...snapshot.accounts.map((c) => ({ id: c.id, name: c.name, type: 'account' as const })),
    ...snapshot.cards.map((c) => ({ id: c.id, name: c.name, type: 'card' as const })),
  ];
  const conversationId = await dep.conversations.currentConversation(tx, newId);
  const messages = await dep.conversations.last(tx, conversationId, MESSAGES_ON_SCREEN);
  const proposals = await dep.conversations.messagesProposals(tx, messages.map((m) => m.id));
  const names = new Map(paymentMethods.map((m) => [m.id, m.name]));
  const context = {
    snapshot, today, estimates: paceEstimates(snapshot, today, OUTLOOK_MONTHS),
    ceilings: new Map(ceilings.flatMap((x): [string, Cents][] => (x.amount === null ? [] : [[x.category, x.amount]]))),
  };
  const cards = proposals.flatMap((p) => buildProposalCard(p, names, context) ?? []);
  const { highlight } = getNow(snapshot, today);
  return {
    paymentMethods, messages: messages.map((m) => ({ ...m, cards: cards.filter((c) => c.messageId === m.id) })),
    left: highlight.type === 'statement' ? highlight.left : null,
    dueMonth: highlight.type === 'statement' ? highlight.referenceMonth : null,
    categoryOptions: categoryOptions([...ceilings.map((x) => x.category), ...snapshot.transactions.flatMap((t) => (t.category === null ? [] : [t.category]))]),
  };
}
