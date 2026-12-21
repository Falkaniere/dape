'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Botao } from '../botao';
import { CAMPO } from '../estilos';

export function InformarSaldo({ contaId, nomeDaConta, enviar = (...a) => fetch(...a), aoMudar }: {
  contaId: string; nomeDaConta: string; enviar?: typeof fetch; aoMudar?: () => void;
}) {
  const router = useRouter?.();
  const chave = useRef(crypto.randomUUID());
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviando) return;
    const f = new FormData(e.currentTarget);
    setEnviando(true);
    setErro(null);
    setOk(false);
    const r = await enviar('/api/cadastros/saldos', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotency_key: chave.current, conta_id: contaId, valor_texto: String(f.get('saldo') ?? ''), negativo: f.get('negativo') === 'on' }),
    });
    const corpo = (await r.json()) as { erro?: { mensagem: string } };
    setEnviando(false);
    if (r.ok) {
      setOk(true);
      chave.current = crypto.randomUUID();
      (aoMudar ?? (() => router?.refresh()))();
    } else setErro(corpo.erro?.mensagem ?? 'Não deu para salvar agora.');
  }

  const id = `saldo-${contaId}`;
  return (
    <form onSubmit={(e) => void salvar(e)} aria-label={`Informar saldo de ${nomeDaConta}`} className="flex flex-col gap-2 pb-2">
      <label htmlFor={id} className="text-[15px] font-bold">Saldo de hoje de {nomeDaConta}</label>
      <input id={id} className={CAMPO} name="saldo" inputMode="decimal" placeholder="1.918" required />
      <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" className="size-5 accent-destaque" name="negativo" /> Está no vermelho (negativo)</label>
      <Botao type="submit" className="h-12" disabled={enviando}>Informar saldo</Botao>
      {ok && <p role="status" className="font-bold">Saldo atualizado.</p>}
      {erro !== null && <p role="alert" className="rounded-xl bg-ceu px-4 py-3 text-ameixa">{erro}</p>}
    </form>
  );
}
