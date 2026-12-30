'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { CategoryOption } from '@/categories';
import { TransactionForm } from '../accounts/transaction-form';
import type { PaymentMethodOption } from '../accounts/transaction-form';
import { DocumentBusyContext } from '../documents/document-busy';
import type { Draft } from './cover-draft';
import { MessageField } from './message-field';
import type { MessageFieldHandle } from './message-field';
import { MessageList } from './message-list';
import type { DrawnAnswer, ScreenMessage } from './message-list';
import type { PurchaseSimulation } from './purchase-wording';
import { SimulationChips } from './simulation-chips';

type Result =
  | { type: 'response'; messageId?: string; simulations?: PurchaseSimulation[]; note?: string | null }
  | { type: 'failure'; text: string; form: { description: string } }
  | { error: { message: string } };

async function readLastLine(r: Response): Promise<Result> {
  const lines = (await r.text()).split('\n').filter((l) => l.trim() !== '');
  const last = lines.at(-1);
  return last === undefined ? { error: { message: 'Sem resposta.' } } : (JSON.parse(last) as Result);
}

/** Chat: sends to /api/chat (NDJSON), shows "pensando" and reloads from the database. AI failure → pre-filled manual form. */
interface Props {
  messages: ScreenMessage[];
  paymentMethods: PaymentMethodOption[];
  categoryOptions?: readonly CategoryOption[];
  send?: typeof fetch;
  /** Painel aberto pelo clipe (foto ou PDF). */
  attachment?: ReactNode;
  /** A question left written for the user. */
  draft?: Draft;
}

export function ChatClient({ messages, paymentMethods, categoryOptions, send = (...a) => fetch(...a), attachment, draft }: Props) {
  const router = useRouter();
  const [thinking, setThinking] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ text: string; description: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only for this visit: the table is not stored, the text that says the same is.
  const [drawn, setDrawn] = useState<Record<string, DrawnAnswer>>({});
  const field = useRef<MessageFieldHandle>(null);
  const [sent, setSent] = useState(false);
  const [attachmentAberto, setAttachmentAberto] = useState(false);
  const [documentBusy, setDocumentBusy] = useState(false);

  const end = useRef<HTMLDivElement>(null);
  // Braces on purpose: recent Chrome returns a promise from scrollIntoView, and React would call it as the effect's cleanup.
  useEffect(() => {
    void end.current?.scrollIntoView({ block: 'nearest' });
  }, [messages.length, pending, failure]);

  async function onSend(text: string) {
    setSent(true);
    setThinking(true);
    setPending(text);
    setFailure(null);
    setError(null);
    try {
      const r = await send('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
      const result = await readLastLine(r);
      if ('error' in result) setError(result.error.message);
      else if (result.type === 'failure') setFailure({ text: result.text, description: result.form.description });
      else {
        const { messageId, simulations = [], note = null } = result;
        if (messageId && simulations.length > 0) setDrawn((d) => ({ ...d, [messageId]: { simulations, note } }));
      }
      router.refresh();
    } catch {
      setFailure({ text: 'Não consegui ler agora.', description: text });
    } finally {
      setThinking(false);
      setPending(null);
    }
  }

  const latest = pending === null ? drawn[messages.at(-1)?.id ?? '']?.simulations.at(-1) : undefined;

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col justify-end gap-2.5 px-4 pt-2 pb-4">
        <MessageList messages={messages} paymentMethods={paymentMethods} drawn={drawn} {...(categoryOptions && { categoryOptions })} onChange={() => router.refresh()} />
        {draft !== undefined && !sent && <p className="m-0 max-w-[300px] self-start rounded-[18px_18px_18px_4px] border border-line bg-white px-4 py-3 leading-[1.4]">{draft.note}</p>}
        {latest !== undefined && <SimulationChips simulation={latest} onSend={(t) => void onSend(t)} onStart={(t) => field.current?.start(t)} disabled={thinking} />}
        {pending !== null && <p className="max-w-[270px] self-end rounded-[18px_18px_4px_18px] bg-plum px-4 py-3 leading-[1.4] whitespace-pre-wrap text-white">{pending}</p>}
        {thinking && <p role="status" className="self-start text-muted">Pensando…</p>}
        {error !== null && <p role="alert" className="rounded-xl border border-line bg-white px-4 py-3">{error}</p>}
        {failure !== null && (
          <section aria-label="Lançar manualmente" className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-4">
            <p role="alert">{failure.text}</p>
            <TransactionForm paymentMethods={paymentMethods} initial={{ description: failure.description }} onChange={() => router.refresh()} />
          </section>
        )}
      </div>
      <div className="sticky bottom-[72px] z-[5] lg:bottom-0">
        {attachment !== undefined && (
          // Hidden, not unmounted: closing the panel must not lose a review.
          <div hidden={!attachmentAberto} className="max-h-[60dvh] overflow-y-auto border-t border-line bg-mist px-5 py-4">
            <DocumentBusyContext value={setDocumentBusy}>{attachment}</DocumentBusyContext>
          </div>
        )}
        <MessageField
          ref={field}
          {...(draft && { initialText: draft.text })}
          onSend={(t) => void onSend(t)} disabled={thinking} waiting={documentBusy ? 'Lendo o documento…' : null}
          {...(attachment !== undefined ? { onAnexar: () => setAttachmentAberto((a) => !a), attachmentAberto } : {})}
        />
      </div>
      {/* The margin is the fixed tab bar of the mobile layout. */}
      <div ref={end} className="scroll-mb-[72px] lg:scroll-mb-0" />
    </div>
  );
}
