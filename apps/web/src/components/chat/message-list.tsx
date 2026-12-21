import { ProposalCard } from './proposal-card';
import type { ProposalCardInfo } from './proposal-card';

export interface ScreenMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  cards: (ProposalCardInfo & { messageId: string })[];
}

/** Messages as PLAIN TEXT (React escapes). The card sits under the user message that originated it. */
export function MessageList({ messages, onChange, send }: { messages: readonly ScreenMessage[]; onChange?: () => void; send?: typeof fetch }) {
  if (messages.length === 0) {
    return <p className="text-[var(--cor-texto-2)]">Escreva o que aconteceu, como “mercado 84,90”, e eu preparo o lançamento para você conferir.</p>;
  }
  return (
    <ol className="flex flex-col gap-3" aria-label="Conversa">
      {messages.map((m) => (
        <li key={m.id} className={`flex flex-col gap-2 ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
          <p className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 ${m.role === 'user' ? 'bg-[var(--cor-destaque)]' : 'bg-white shadow-sm'}`}>{m.text}</p>
          {m.cards.map((c) => <ProposalCard key={c.id} card={c} {...(onChange ? { onChange } : {})} {...(send ? { send } : {})} />)}
        </li>
      ))}
    </ol>
  );
}
