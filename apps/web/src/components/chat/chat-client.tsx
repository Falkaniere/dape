'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { TransactionForm } from '../accounts/transaction-form';
import type { PaymentMethodOption } from '../accounts/transaction-form';
import { MessageField } from './message-field';
import { MessageList } from './message-list';
import type { ScreenMessage } from './message-list';

type Result =
  | { type: 'response' }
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
  send?: typeof fetch;
  /** Painel aberto pelo clipe (foto ou PDF). */
  attachment?: ReactNode;
  /** Why the plan does not allow writing; the history stays visible. */
  blocked?: string | null;
}

export function ChatClient({ messages, paymentMethods, send = (...a) => fetch(...a), attachment, blocked = null }: Props) {
  const router = useRouter();
  const [thinking, setThinking] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ text: string; description: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attachmentAberto, setAttachmentAberto] = useState(false);

  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [messages.length, pending, failure]);

  async function onSend(text: string) {
    setThinking(true);
    setPending(text);
    setFailure(null);
    setError(null);
    try {
      const r = await send('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
      const result = await readLastLine(r);
      if ('error' in result) setError(result.error.message);
      else if (result.type === 'failure') setFailure({ text: result.text, description: result.form.description });
      router.refresh();
    } catch {
      setFailure({ text: 'Não consegui ler agora.', description: text });
    } finally {
      setThinking(false);
      setPending(null);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col justify-end gap-2.5 px-5 pt-2 pb-4">
        <MessageList messages={messages} paymentMethods={paymentMethods} onChange={() => router.refresh()} />
        {pending !== null && <p className="max-w-[270px] self-end rounded-[18px_18px_4px_18px] bg-plum px-4 py-3 leading-[1.4] whitespace-pre-wrap text-white">{pending}</p>}
        {thinking && <p role="status" className="self-start text-muted">Pensando…</p>}
        {error !== null && <p role="alert" className="rounded-xl bg-white px-4 py-3">{error}</p>}
        {failure !== null && (
          <section aria-label="Lançar manualmente" className="flex flex-col gap-2 rounded-2xl bg-white p-4">
            <p role="alert">{failure.text}</p>
            <TransactionForm paymentMethods={paymentMethods} initial={{ description: failure.description }} onChange={() => router.refresh()} />
          </section>
        )}
      </div>
      <div className="sticky bottom-[72px] z-[5] lg:bottom-0">
        {blocked !== null ? (
          <section aria-label="Assinatura" className="flex flex-col gap-2 border-t border-line bg-white px-5 py-4">
            <p className="m-0">{blocked}</p>
            <Link href="/plans" className="flex min-h-12 items-center justify-center rounded-xl bg-accent font-bold text-plum no-underline">Ver planos</Link>
          </section>
        ) : (
          <>
          {attachmentAberto && attachment !== undefined && <div className="max-h-[60dvh] overflow-y-auto border-t border-line bg-mist px-5 py-4">{attachment}</div>}
          <MessageField
            onSend={(t) => void onSend(t)} disabled={thinking}
            {...(attachment !== undefined ? { onAnexar: () => setAttachmentAberto((a) => !a), attachmentAberto } : {})}
          />
          </>
        )}
      </div>
      {/* The margin is the fixed tab bar of the mobile layout. */}
      <div ref={end} className="scroll-mb-[72px] lg:scroll-mb-0" />
    </div>
  );
}
