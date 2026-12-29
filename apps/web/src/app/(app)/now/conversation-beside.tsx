import { unstable_rethrow } from 'next/navigation';
import { createLogger } from '@/server/infra/logger-allowlist';
import { loadConversation } from '@/server/session/load-conversation';
import { ConversationBody } from '../chat/conversation-body';

/** The Conversa beside Agora. When it cannot be read, only the panel says so: how much still fits stays on the screen. */
export async function ConversationBeside() {
  let loaded;
  try {
    loaded = await loadConversation();
  } catch (error) {
    unstable_rethrow(error); // the redirect to the sign-in is an exception too
    createLogger().error({ route: 'now/conversation', status: 500, duration_ms: 0 });
    return <p role="alert" className="m-0 px-5 text-base leading-[1.45]">Não deu para abrir a conversa agora. <a href="/now" className="inline-flex min-h-11 items-center text-plum underline underline-offset-[3px]">Tentar de novo</a></p>;
  }
  return <ConversationBody loaded={loaded} />;
}
