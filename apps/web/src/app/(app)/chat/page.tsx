import { DocumentUpload } from '@/components/documents/document-upload';
import { ChatClient } from '@/components/chat/chat-client';
import { chatDependencies } from '@/server/composition-chat';
import { getChat } from '@/server/use-cases/ai/get-chat';
import { TERMS_VERSION, verifyConsent } from '@/server/use-cases/ai/usage-control';
import { parseContent } from '@/server/content/parse-content';
import { requireSession } from '@/server/session/user-data';
import { Consent } from './consent';

export const dynamic = 'force-dynamic';

const Title = 'm-0 font-title text-[26px] font-bold';

export default async function Page() {
  const claims = await requireSession();
  const { chat } = chatDependencies();
  const consented = await chat.executor.withUserTransaction(claims, (tx) => verifyConsent(chat.usage, tx));
  if (!consented) {
    return (
      <main className="flex flex-1 flex-col gap-4 bg-sky px-6 pt-14 pb-[104px] lg:mx-auto lg:w-full lg:max-w-2xl lg:pt-6 lg:pb-8">
        <h1 className={Title}>Conversa</h1>
        <Consent terms={parseContent('terms-ai-v1')} version={TERMS_VERSION} />
      </main>
    );
  }
  const { messages, methods } = await chat.executor.withUserTransaction(
    claims,
    (tx) => getChat({ chats: chat.chats, snapshot: chat.tools.map.snapshot }, tx, chat.ids()),
    { write: true },
  );
  return (
    <main className="flex flex-1 flex-col bg-sky pb-[72px] lg:mx-auto lg:w-full lg:max-w-2xl lg:pb-0">
      <h1 className={`${Title} px-6 pt-14 pb-3 lg:pt-6`}>Conversa</h1>
      <ChatClient messages={messages} methods={methods} attachment={<DocumentUpload methods={methods} />} />
    </main>
  );
}
