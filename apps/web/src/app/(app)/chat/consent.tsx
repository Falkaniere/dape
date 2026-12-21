'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/button';

/** AI terms of use. Without a current acceptance, chat stays off and manual entry keeps working. */
export function Consent({ terms, version, send = (...a) => fetch(...a) }: { terms: string; version: string; send?: typeof fetch }) {
  const router = useRouter?.();
  const [accepted, setAccepted] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept(e: FormEvent) {
    e.preventDefault();
    if (!accepted || sending) return;
    setSending(true);
    setError(null);
    const r = await send('/api/ai/consent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version }) });
    setSending(false);
    if (r.ok) router?.refresh();
    else setError(((await r.json()) as { error?: { message: string } }).error?.message ?? 'Não deu para registrar agora.');
  }

  return (
    <section aria-labelledby="title-terms" className="flex flex-col gap-4">
      <h2 id="title-terms" className="font-titulo text-xl font-bold">Antes de conversar</h2>
      <div className="whitespace-pre-line rounded-2xl bg-white p-4 text-sm shadow-sm">{terms}</div>
      <form onSubmit={(e) => void accept(e)} className="flex flex-col gap-3">
        <label className="flex min-h-11 items-start gap-2">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
          <span>Li e aceito que meus textos, fotos e PDFs passem pela IA da Anthropic.</span>
        </label>
        <Button type="submit" disabled={!accepted || sending}>Aceitar e continuar</Button>
        {error !== null && <p role="alert">{error}</p>}
      </form>
      <p>Prefere não usar a IA? <Link href="/accounts" className="font-bold underline">Lance manualmente em Contas</Link>.</p>
    </section>
  );
}
