'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { requestJson } from '../../client/request-json';
import { RichText } from '../rich-text';
import { BUTTON_CONTORNO, CARD, TITLE_SECAO } from '../styles';

/** The AI terms and the way out of them. Accepting again happens in the Conversa, where the terms are read first. */
export function AiConsent({ terms, consented, send = (...a) => fetch(...a) }: { terms: string; consented: boolean; send?: typeof fetch }) {
  const [withdrawn, setWithdrawn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const active = consented && !withdrawn;
  const status = useRef<HTMLParagraphElement>(null);
  // The button that had the focus is gone.
  useEffect(() => { if (withdrawn) status.current?.focus(); }, [withdrawn]);

  async function withdraw() {
    setBusy(true);
    setError(null);
    const r = await requestJson(send, '/api/ai/consent', { method: 'DELETE' });
    setBusy(false);
    if (r.ok) setWithdrawn(true);
    else setError(r.body.error?.message ?? 'Não deu para retirar o aceite agora. Tente de novo.');
  }

  return (
    <section aria-labelledby="title-ai" className={CARD}>
      <h2 id="title-ai" className={TITLE_SECAO}>Uso da IA</h2>
      <p ref={status} role="status" tabIndex={-1} className="m-0 leading-[1.4]">
        {withdrawn && 'Aceite retirado. '}
        {active
          ? 'Você aceitou que a IA da Anthropic leia suas mensagens, fotos e PDFs, e os números usados nas respostas.'
          : 'A IA está desligada: nada seu é enviado a ela. O lançamento manual continua funcionando.'}
      </p>
      <details className="border-t border-line-light">
        <summary className="flex min-h-11 cursor-pointer items-center py-2 font-bold">Como a IA usa os seus dados</summary>
        <div className="pb-3"><RichText text={terms} /></div>
      </details>
      {active
        ? <button type="button" disabled={busy} onClick={() => void withdraw()} className={`${BUTTON_CONTORNO} self-start disabled:opacity-50`}>Retirar o aceite</button>
        : <Link href="/chat" className={`${BUTTON_CONTORNO} self-start`}>Ler e aceitar na Conversa</Link>}
      {error !== null && <p role="alert" className="m-0 rounded-xl bg-sky px-4 py-3">{error}</p>}
    </section>
  );
}
