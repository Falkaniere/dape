'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { requestJson } from '@/client/request-json';
import { Button } from '@/components/button';
import { RichText } from '@/components/rich-text';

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
    const r = await requestJson(send, '/api/ai/consent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version }) });
    setSending(false);
    if (r.ok) router?.refresh();
    else setError(r.body.error?.message ?? 'Não deu para registrar agora.');
  }

  return (
    <section aria-labelledby="title-terms" className="flex flex-col gap-4">
      <h2 id="title-terms" className="m-0 font-heading text-xl font-bold">Antes de conversar</h2>
      <div className="max-h-[50dvh] overflow-y-auto rounded-2xl border border-line bg-white p-4"><RichText text={terms} /></div>
      <form onSubmit={(e) => void accept(e)} className="flex flex-col gap-3">
        <label className="flex min-h-11 items-start gap-3 leading-[1.4]">
          <input type="checkbox" className="mt-0.5 size-5 flex-none accent-plum" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
          <span>Li e aceito que meus textos, fotos, PDFs e os números usados nas respostas passem pela IA da Anthropic.</span>
        </label>
        <Button type="submit" className="h-[52px] text-lg" disabled={!accepted || sending}>Aceitar e continuar</Button>
        {error !== null && <p role="alert" className="rounded-xl border border-line bg-white px-4 py-3">{error}</p>}
      </form>
      <p className="leading-[1.4]">Prefere não usar a IA? <Link href="/accounts" className="font-bold text-plum underline underline-offset-4">Lance manualmente em Contas</Link>.</p>
    </section>
  );
}
