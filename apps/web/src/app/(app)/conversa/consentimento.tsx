'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Botao } from '@/componentes/botao';

/** Termo de uso da IA. Sem aceite vigente, o chat fica desligado e o lançamento manual continua funcionando. */
export function Consentimento({ termo, versao, enviar = (...a) => fetch(...a) }: { termo: string; versao: string; enviar?: typeof fetch }) {
  const router = useRouter?.();
  const [aceito, setAceito] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function aceitar(e: FormEvent) {
    e.preventDefault();
    if (!aceito || enviando) return;
    setEnviando(true);
    setErro(null);
    const r = await enviar('/api/ia/consentimento', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ versao }) });
    setEnviando(false);
    if (r.ok) router?.refresh();
    else setErro(((await r.json()) as { erro?: { mensagem: string } }).erro?.mensagem ?? 'Não deu para registrar agora.');
  }

  return (
    <section aria-labelledby="titulo-termo" className="flex flex-col gap-4">
      <h2 id="titulo-termo" className="m-0 font-titulo text-xl font-bold">Antes de conversar</h2>
      <div className="max-h-[50dvh] overflow-y-auto rounded-2xl bg-white p-4 text-[15px] leading-[1.5] whitespace-pre-line">{termo}</div>
      <form onSubmit={(e) => void aceitar(e)} className="flex flex-col gap-3">
        <label className="flex min-h-11 items-start gap-3 leading-[1.4]">
          <input type="checkbox" className="mt-0.5 size-5 flex-none accent-ameixa" checked={aceito} onChange={(e) => setAceito(e.target.checked)} />
          <span>Li e aceito que meus textos, fotos e PDFs passem pela IA da Anthropic.</span>
        </label>
        <Botao type="submit" className="h-[52px] text-lg" disabled={!aceito || enviando}>Aceitar e continuar</Botao>
        {erro !== null && <p role="alert" className="rounded-xl bg-white px-4 py-3">{erro}</p>}
      </form>
      <p className="leading-[1.4]">Prefere não usar a IA? <Link href="/contas" className="font-bold text-ameixa underline underline-offset-4">Lance manualmente em Contas</Link>.</p>
    </section>
  );
}
