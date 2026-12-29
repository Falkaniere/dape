import { chatDependencies } from '../chat-composition';
import { readContent } from '../content/read-content';
import { getConversation } from '../use-cases/ai/get-conversation';
import type { Conversation } from '../use-cases/ai/get-conversation';
import { TERMS_VERSION, verifyConsent } from '../use-cases/ai/usage-control';
import { requireSession } from './user-data';

export type LoadedConversation = ({ consented: true } & Conversation) | { consented: false; terms: string; version: string };

/** The conversation, or the terms while they were not accepted. The same for its own page and for the panel beside Agora. */
export async function loadConversation(): Promise<LoadedConversation> {
  const claims = await requireSession();
  const { chat } = chatDependencies();
  const consented = await chat.executor.withUserDbTransaction(claims, (tx) => verifyConsent(chat.usage, tx));
  if (!consented) return { consented, terms: readContent('ai-terms-v1'), version: TERMS_VERSION };
  const conversation = await chat.executor.withUserDbTransaction(
    claims,
    (tx) => getConversation({ conversations: chat.conversations, ...chat.tools.numbers }, tx, chat.ids()),
    { write: true },
  );
  return { consented, ...conversation };
}
