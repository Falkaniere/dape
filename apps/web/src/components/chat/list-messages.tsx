import { CardProposal } from './card-proposal';
import type { CardData } from './card-proposal';

export interface ScreenMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  cards: (CardData & { messageId: string })[];
}

const Balloon = 'm-0 px-4 py-3 text-base leading-[1.4] whitespace-pre-wrap';
const PERSON = `${Balloon} max-w-[270px] rounded-[18px_18px_4px_18px] bg-plum text-white`;
const APP = `${Balloon} max-w-[300px] rounded-[4px_18px_18px_18px] bg-white text-plum`;

/** Messages as PLAIN TEXT (React escapes). The card sits under the user message that originated it. */
export function ListMessages({ messages, toChange, send }: { messages: readonly ScreenMessage[]; toChange?: () => void; send?: typeof fetch }) {
  if (messages.length === 0) {
    return <p className={`${APP} self-start`}>Escreva o que aconteceu, como “mercado 84,90”, e eu preparo o lançamento para você conferir.</p>;
  }
  return (
    <ol className="m-0 flex list-none flex-col gap-2.5 p-0" aria-label="Conversa">
      {messages.map((m) => (
        <li key={m.id} className={`flex flex-col gap-2.5 ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
          <p className={m.role === 'user' ? PERSON : APP}>{m.text}</p>
          {m.cards.map((c) => <CardProposal key={c.id} card={c} {...(toChange ? { toChange } : {})} {...(send ? { send } : {})} />)}
        </li>
      ))}
    </ol>
  );
}
