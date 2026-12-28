import { DocumentSubmission } from '@/components/documents/document-upload';
import { ChatHeader } from '@/components/chat/chat-header';
import { ChatClient } from '@/components/chat/chat-client';
import { chatDependencies } from '@/server/chat-composition';
import { getConversation } from '@/server/use-cases/ai/get-conversation';
import { TERMS_VERSION, verifyConsent } from '@/server/use-cases/ai/usage-control';
import { readContent } from '@/server/content/read-content';
import { requireSession } from '@/server/session/user-data';
import { Consent } from './consent';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const claims = await requireSession();
  const { chat } = chatDependencies();
  const consented = await chat.executor.withUserDbTransaction(claims, (tx) => verifyConsent(chat.usage, tx));
  if (!consented) {
    return (
      <main className="flex flex-1 flex-col gap-4 bg-mist pb-[104px] lg:mx-auto lg:w-full lg:max-w-2xl lg:pb-8">
        <ChatHeader left={null} />
        <div className="px-5"><Consent terms={readContent('ai-terms-v1')} version={TERMS_VERSION} /></div>
      </main>
    );
  }
  const { messages, paymentMethods, left, categoryOptions } = await chat.executor.withUserDbTransaction(
    claims,
    (tx) => getConversation({ conversations: chat.conversations, ...chat.tools.numbers }, tx, chat.ids()),
    { write: true },
  );
  return (
    <main className="flex flex-1 flex-col bg-mist pb-[72px] lg:mx-auto lg:w-full lg:max-w-2xl lg:pb-0">
      <ChatHeader left={left} />
      <ChatClient messages={messages} paymentMethods={paymentMethods} categoryOptions={categoryOptions} attachment={<DocumentSubmission paymentMethods={paymentMethods} />} />
    </main>
  );
}
