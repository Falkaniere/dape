import type { PaymentMethodOption } from '../accounts/transaction-form';
import type { CategoryOption } from '@/categories';
import { ProposalCard } from './proposal-card';
import type { ProposalCardInfo } from './proposal-card';
import { PurchaseCard } from './purchase-card';
import type { PurchaseSimulation } from './purchase-wording';

export interface DrawnAnswer {
  simulations: readonly PurchaseSimulation[];
  /** What the answer says besides the comparisons. */
  note: string | null;
}

export interface ScreenMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  cards: (ProposalCardInfo & { messageId: string })[];
}

const BUBBLE = 'm-0 px-4 py-3 text-base leading-[1.4] whitespace-pre-wrap';
const PERSON = `${BUBBLE} max-w-[270px] rounded-[18px_18px_4px_18px] bg-plum text-white`;
const APP = `${BUBBLE} max-w-[330px] rounded-[4px_18px_18px_18px] border border-line bg-white text-plum`;

/** Messages as PLAIN TEXT (React escapes). The card sits under the user message that originated it. */
export function MessageList({ messages, paymentMethods = [], categoryOptions, drawn = {}, onChange, send }: {
  messages: readonly ScreenMessage[]; paymentMethods?: PaymentMethodOption[];
  categoryOptions?: readonly CategoryOption[];
  /** Comparisons to draw in place of the text that says the same, by message id. */
  drawn?: Readonly<Record<string, DrawnAnswer>>;
  onChange?: () => void; send?: typeof fetch;
}) {
  if (messages.length === 0) {
    return <p className={`${APP} self-start`}>Diga um gasto, mande a foto da nota ou pergunte se dá para comprar algo.</p>;
  }
  return (
    <ol className="m-0 flex list-none flex-col gap-2.5 p-0" aria-label="Conversa">
      {messages.map((m) => {
        const { simulations, note } = drawn[m.id] ?? { simulations: [], note: m.text };
        return (
        <li key={m.id} className={`flex flex-col gap-2.5 ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
          {simulations.map((s, i) => <PurchaseCard key={i} simulation={s} />)}
          {note !== null && <p className={m.role === 'user' ? PERSON : APP}>{note}</p>}
          {m.cards.map((c) => <ProposalCard key={c.id} card={c} paymentMethods={paymentMethods} {...(categoryOptions && { categoryOptions })} {...(onChange ? { onChange } : {})} {...(send ? { send } : {})} />)}
        </li>
        );
      })}
    </ol>
  );
}
