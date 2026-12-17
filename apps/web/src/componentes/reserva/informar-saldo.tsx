'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Botao } from '../botao';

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
    <form onSubmit={(e) => void salvar(e)} aria-label={`Informar saldo de ${nomeDaConta}`} className="mt-2 flex flex-col gap-2">
      <label htmlFor={id}>Saldo de hoje de {nomeDaConta}</label>
      <input id={id} name="saldo" inputMode="decimal" placeholder="1.918" required />
      <label><input type="checkbox" name="negativo" /> Está no vermelho (negativo)</label>
      <Botao type="submit" disabled={enviando}>Informar saldo</Botao>
      {ok && <p role="status">Saldo atualizado.</p>}
      {erro !== null && <p role="alert">{erro}</p>}
    </form>
  );
}
