import type { PaymentMethodOption } from '../accounts/transaction-form';
import type { SimulationComparison } from '@/server/ai/tools/definitions';
import { ProposalCard } from './proposal-card';
import type { ProposalCardInfo } from './proposal-card';
import { SimulationCard } from './simulation-card';

export interface ScreenMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  cards: (ProposalCardInfo & { messageId: string })[];
}

const BUBBLE = 'm-0 px-4 py-3 text-base leading-[1.4] whitespace-pre-wrap';
const PERSON = `${BUBBLE} max-w-[270px] rounded-[18px_18px_4px_18px] bg-plum text-white`;
const APP = `${BUBBLE} max-w-[300px] rounded-[4px_18px_18px_18px] bg-white text-plum`;

/** Messages as PLAIN TEXT (React escapes). The card sits under the user message that originated it. */
export function MessageList({ messages, paymentMethods = [], simulations = {}, onChange, send }: {
  messages: readonly ScreenMessage[]; paymentMethods?: PaymentMethodOption[];
  /** Comparison to show under each answer, by message id. */
  simulations?: Readonly<Record<string, SimulationComparison>>;
  onChange?: () => void; send?: typeof fetch;
}) {
  if (messages.length === 0) {
    return <p className={`${APP} self-start`}>Escreva o que aconteceu, como “mercado 84,90”, e eu preparo o lançamento para você conferir.</p>;
  }
  return (
    <ol className="m-0 flex list-none flex-col gap-2.5 p-0" aria-label="Conversa">
      {messages.map((m) => (
        <li key={m.id} className={`flex flex-col gap-2.5 ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
          <p className={m.role === 'user' ? PERSON : APP}>{m.text}</p>
          {simulations[m.id] !== undefined && <SimulationCard simulation={simulations[m.id] as SimulationComparison} />}
          {m.cards.map((c) => <ProposalCard key={c.id} card={c} paymentMethods={paymentMethods} {...(onChange ? { onChange } : {})} {...(send ? { send } : {})} />)}
        </li>
      ))}
    </ol>
  );
}
