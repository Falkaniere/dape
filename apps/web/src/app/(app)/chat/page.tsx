import { DocumentSubmission } from '@/components/documents/document-upload';
import { ChatClient } from '@/components/chat/chat-client';
import { chatDependencies } from '@/server/chat-composition';
import { getConversation } from '@/server/use-cases/ai/get-conversation';
import { TERMS_VERSION, verifyConsent } from '@/server/use-cases/ai/usage-control';
import { readContent } from '@/server/content/read-content';
import { loadPlanView } from '@/server/session/plan-status';
import { requireSession } from '@/server/session/user-data';
import { Consent } from './consent';

export const dynamic = 'force-dynamic';

const TITLE = 'm-0 font-heading text-[26px] font-bold';

export default async function Page() {
  const claims = await requireSession();
  const { chat } = chatDependencies();
  const consented = await chat.executor.withUserDbTransaction(claims, (tx) => verifyConsent(chat.usage, tx));
  const plan = await loadPlanView();
  const blocked = plan?.blocked ?? null;
  // Without access there is nothing to consent to: the person only reads the history.
  if (!consented && blocked === null) {
    return (
      <main className="flex flex-1 flex-col gap-4 bg-sky px-6 pt-14 pb-[104px] lg:mx-auto lg:w-full lg:max-w-2xl lg:pt-6 lg:pb-8">
        <h1 className={TITLE}>Conversa</h1>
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
    <main className="flex flex-1 flex-col bg-sky pb-[72px] lg:mx-auto lg:w-full lg:max-w-2xl lg:pb-0">
      <h1 className={`${TITLE} px-6 pt-14 pb-3 lg:pt-6`}>Conversa</h1>
      <ChatClient
        messages={messages} paymentMethods={paymentMethods} blocked={blocked}
        attachment={<DocumentSubmission paymentMethods={paymentMethods} multiMonthSlots={plan?.multiMonthSlots ?? null} />}
      />
    </main>
  );
}
