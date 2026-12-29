import { ChatHeader } from '@/components/chat/chat-header';
import { loadConversation } from '@/server/session/load-conversation';
import { ConversationBody } from './conversation-body';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const loaded = await loadConversation();
  return (
    <main className="flex flex-1 flex-col bg-mist pb-[72px] lg:px-[max(0px,calc(50%-21rem))] lg:pb-0">
      <ChatHeader left={loaded.consented ? loaded.left : null} />
      <ConversationBody loaded={loaded} />
    </main>
  );
}
