import { ChatHeader } from '@/components/chat/chat-header';
import { coverDraft } from '@/components/chat/cover-draft';
import { loadConversation } from '@/server/session/load-conversation';
import { ConversationBody } from './conversation-body';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }: { searchParams: Promise<{ ask?: string | string[] }> }) {
  const { ask } = await searchParams;
  const loaded = await loadConversation();
  const draft = ask === 'cover' && loaded.consented ? coverDraft(loaded.left, loaded.dueMonth) : null;
  return (
    <main className="flex flex-1 flex-col bg-mist pb-[72px] lg:px-[max(0px,calc(50%-21rem))] lg:pb-0">
      <ChatHeader left={loaded.consented ? loaded.left : null} />
      <ConversationBody loaded={loaded} draft={draft} />
    </main>
  );
}
