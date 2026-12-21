'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { Botao } from '../botao';
import { BOTAO_CONTORNO, BOTAO_TEXTO } from '../estilos';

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

  const valorGrande = cartao.valor === null ? null : `${cartao.valor}${cartao.parcelas > 1 ? ` em ${cartao.parcelas}x` : ''}`;
  const detalhes = [cartao.data, cartao.meio].filter((x) => x !== null);

  return (
    <article
      aria-label={`Proposta: ${cartao.descricao}`}
      className="flex w-[300px] max-w-full flex-col gap-2 rounded-[4px_18px_18px_18px] bg-white px-4 py-3.5 text-base leading-[1.4] text-ameixa"
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="m-0">{cartao.descricao}</p>
        {valorGrande !== null && <p className="m-0 font-titulo text-2xl font-bold whitespace-nowrap">{valorGrande}</p>}
      </div>
      <p className="m-0 border-t border-linha-clara pt-2 text-texto-2">{cartao.valor === null ? 'Falta o valor.' : detalhes.join(' · ')}</p>
      {estado === 'pendente' && (
        <div className="flex gap-2">
          <Botao type="button" className="h-[46px] flex-1 rounded-[10px]" disabled={ocupado || cartao.valor === null} onClick={() => void confirmar()}>Está certo</Botao>
          <Link href="/contas" className={`${BOTAO_CONTORNO} h-[46px] flex-1`}>Corrigir</Link>
        </div>
      )}
      {estado === 'confirmada' && (
        <div className="flex flex-wrap items-center gap-4">
          <span role="status" className="font-bold">Anotado.</span>
          <button type="button" disabled={ocupado} onClick={() => void desfazer()} className={BOTAO_TEXTO}>Desfazer</button>
        </div>
      )}
      {estado === 'desfeita' && <p role="status" className="m-0 text-texto-2">Desfeito. Nada foi apagado: o lançamento só saiu das contas.</p>}
      {estado === 'indisponivel' && <p role="status" className="m-0 text-texto-2">Essa proposta não está mais disponível.</p>}
      {erro !== null && (
        <div role="alert" className="flex flex-col gap-2">
          <p className="m-0">{erro}</p>
          {erro.startsWith('Parece') && <Botao type="button" onClick={() => void confirmar(true)}>Lançar mesmo assim</Botao>}
        </div>
      )}
    </article>
  );
}
