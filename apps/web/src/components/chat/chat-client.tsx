'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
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

/** Chat: sends to /api/chat (NDJSON), shows "thinking" and reloads from the database. AI failure → pre-filled manual form. */
export function ChatClient({ messages, paymentMethods, send = (...a) => fetch(...a) }: { messages: ScreenMessage[]; paymentMethods: PaymentMethodOption[]; send?: typeof fetch }) {
  const router = useRouter();
  const [thinking, setThinking] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ text: string; description: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    <div className="flex flex-col gap-4">
      <MessageList messages={messages} onChange={() => router.refresh()} />
      {pending !== null && <p className="self-end rounded-2xl bg-[var(--cor-destaque)] px-4 py-2">{pending}</p>}
      {thinking && <p role="status" className="text-[var(--cor-texto-2)]">Pensando…</p>}
      {error !== null && <p role="alert">{error}</p>}
      {failure !== null && (
        <section aria-label="Lançar manualmente" className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm">
          <p role="alert">{failure.text}</p>
          <TransactionForm paymentMethods={paymentMethods} initialDescription={failure.description} onChange={() => router.refresh()} />
        </section>
      )}
      <MessageField onSend={(t) => void onSend(t)} disabled={thinking} />
    </div>
  );
}
