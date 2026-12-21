import { DocumentSubmission } from '@/components/documents/document-upload';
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
      <main className="flex flex-col gap-6 p-6">
        <h1 className="font-titulo text-2xl font-bold">Conversa</h1>
        <Consent terms={readContent('ai-terms-v1')} version={TERMS_VERSION} />
      </main>
    );
  }
  const { messages, paymentMethods } = await chat.executor.withUserDbTransaction(
    claims,
    (tx) => getConversation({ conversations: chat.conversations, snapshot: chat.tools.map.snapshot }, tx, chat.ids()),
    { write: true },
  );
  return (
    <main className="flex flex-col gap-6 p-6">
      <h1 className="font-titulo text-2xl font-bold">Conversa</h1>
      <ChatClient messages={messages} paymentMethods={paymentMethods} />
      <section aria-label="Enviar foto ou PDF" className="flex flex-col gap-3">
        <DocumentSubmission paymentMethods={paymentMethods} />
      </section>
    </main>
  );
}
