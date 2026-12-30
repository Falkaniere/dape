import { ChatClient } from '@/components/chat/chat-client';
import type { Draft } from '@/components/chat/cover-draft';
import { DocumentSubmission } from '@/components/documents/document-upload';
import type { LoadedConversation } from '@/server/session/load-conversation';
import { Consent } from './consent';

/** What the Conversa has under its title, on its own page and beside Agora. */
export function ConversationBody({ loaded, draft = null }: { loaded: LoadedConversation; draft?: Draft | null }) {
  if (!loaded.consented) return <div className="px-5 pb-8"><Consent terms={loaded.terms} version={loaded.version} /></div>;
  const { messages, paymentMethods, categoryOptions } = loaded;
  return <ChatClient messages={messages} paymentMethods={paymentMethods} categoryOptions={categoryOptions} {...(draft && { draft })} attachment={<DocumentSubmission paymentMethods={paymentMethods} />} />;
}
