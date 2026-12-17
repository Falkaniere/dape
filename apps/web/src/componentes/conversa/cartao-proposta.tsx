'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { Botao } from '../botao';

export interface DadosDoCartao {
  id: string;
  status: 'pendente' | 'confirmada' | 'descartada' | 'expirada';
  lancamentoId: string | null;
  descricao: string;
  valor: string | null;
  parcelas: number;
  data: string | null;
  meio: string | null;
}

interface Props {
  cartao: DadosDoCartao;
  aoMudar?: () => void;
  enviar?: typeof fetch;
}

type Estado = 'pendente' | 'confirmada' | 'desfeita' | 'indisponivel';

function estadoInicial(s: DadosDoCartao['status']): Estado {
  return s === 'confirmada' ? 'confirmada' : s === 'pendente' ? 'pendente' : 'indisponivel';
}

/** Cartão da proposta: "Está certo" confirma, "Corrigir" abre o formulário manual, "Desfazer" aparece depois de confirmar. */
export function CartaoProposta({ cartao, aoMudar, enviar = (...a) => fetch(...a) }: Props) {
  const chave = useRef(crypto.randomUUID());
  const [estado, setEstado] = useState<Estado>(estadoInicial(cartao.status));
  const [lancamentoId, setLancamentoId] = useState(cartao.lancamentoId);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function confirmar(mesmoAssim = false) {
    if (ocupado) return;
    setOcupado(true);
    setErro(null);
    const r = await enviar(`/api/propostas/${cartao.id}/confirmar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': chave.current },
      body: JSON.stringify({ confirmar_mesmo_assim: mesmoAssim }),
    });
    const corpo = (await r.json()) as { lancamento_id?: string; erro?: { mensagem: string }; suspeitas?: string[] };
    setOcupado(false);
    if (r.status === 201 || r.status === 200) {
      setLancamentoId(corpo.lancamento_id ?? null);
      setEstado('confirmada');
      aoMudar?.();
    } else if (r.status === 409 && corpo.suspeitas) {
      setErro(`Parece que isso já foi lançado: ${corpo.suspeitas.join(' ')}`);
    } else setErro(corpo.erro?.mensagem ?? 'Não deu para confirmar agora.');
  }

  async function desfazer() {
    if (ocupado || lancamentoId === null) return;
    setOcupado(true);
    const r = await enviar(`/api/lancamentos/${lancamentoId}/desfazer`, { method: 'POST' });
    setOcupado(false);
    if (r.ok) {
      setEstado('desfeita');
      aoMudar?.();
    } else setErro('Não deu para desfazer agora.');
  }

  const linhas = [cartao.valor === null ? null : `${cartao.valor}${cartao.parcelas > 1 ? ` em ${cartao.parcelas}x` : ''}`, cartao.data, cartao.meio].filter((x) => x !== null);

  return (
    <article aria-label={`Proposta: ${cartao.descricao}`} className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm">
      <p className="font-bold">{cartao.descricao}</p>
      <p className="text-sm text-[var(--cor-texto-2)]">{cartao.valor === null ? 'Falta o valor.' : linhas.join(' · ')}</p>
      {estado === 'pendente' && (
        <div className="flex flex-wrap gap-2">
          <Botao type="button" disabled={ocupado || cartao.valor === null} onClick={() => void confirmar()}>Está certo</Botao>
          <Link href="/contas" className="inline-flex min-h-11 items-center px-4 font-bold underline">Corrigir</Link>
        </div>
      )}
      {estado === 'confirmada' && (
        <div className="flex flex-wrap items-center gap-2">
          <span role="status">Anotado.</span>
          <Botao type="button" disabled={ocupado} onClick={() => void desfazer()}>Desfazer</Botao>
        </div>
      )}
      {estado === 'desfeita' && <p role="status">Desfeito. Nada foi apagado: o lançamento só saiu das contas.</p>}
      {estado === 'indisponivel' && <p role="status">Essa proposta não está mais disponível.</p>}
      {erro !== null && (
        <div role="alert">
          <p>{erro}</p>
          {erro.startsWith('Parece') && <Botao type="button" onClick={() => void confirmar(true)}>Lançar mesmo assim</Botao>}
        </div>
      )}
    </article>
  );
}
