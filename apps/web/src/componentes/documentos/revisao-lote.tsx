'use client';

import { useState } from 'react';
import { Botao } from '../botao';
import { BOTAO_CONTORNO } from '../estilos';

export interface ItemDaRevisao {
  propostaId: string;
  status: 'pendente' | 'precisa_de_dados';
  resumo: string;
  efeitos: string[];
  faltando: { campo: string; pergunta: string }[];
  suspeitasDuplicata: string[];
  marcadaPorPadrao: boolean;
}

export type ConciliacaoDaRevisao =
  | { tipo: 'sem_total' }
  | { tipo: 'conciliado'; total: string }
  | { tipo: 'diferenca'; total: string; soma: string; diferenca: string; aviso: string };

export interface LoteParaRevisar {
  loteId: string;
  conciliacao: ConciliacaoDaRevisao;
  avisos: string[];
  itens: ItemDaRevisao[];
}

interface Props {
  lote: LoteParaRevisar;
  aoDecidir?: (r: { confirmadas: number; descartadas: number }) => void;
  enviar?: typeof fetch;
}

/** Revisão do lote: duplicatas e linhas incompletas começam DESMARCADAS; a diferença com o total do documento vem do código. */
export function RevisaoLote({ lote, aoDecidir, enviar = (...a) => fetch(...a) }: Props) {
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set(lote.itens.filter((i) => i.marcadaPorPadrao).map((i) => i.propostaId)));
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  function alternar(id: string) {
    setMarcadas((atual) => {
      const nova = new Set(atual);
      if (!nova.delete(id)) nova.add(id);
      return nova;
    });
  }

  async function decidir(corpo: { modo: 'todas' } | { modo: 'descartar' } | { modo: 'selecionadas'; ids: string[] }) {
    if (ocupado) return;
    setOcupado(true);
    setErro(null);
    const r = await enviar(`/api/lotes/${lote.loteId}/decidir`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    const json = (await r.json()) as { confirmadas?: number; descartadas?: number; erro?: { mensagem: string } };
    setOcupado(false);
    if (r.ok) {
      const [c, d] = [json.confirmadas ?? 0, json.descartadas ?? 0];
      setResultado(`${c} lançamento(s) anotado(s) e ${d} descartado(s).`);
      aoDecidir?.({ confirmadas: c, descartadas: d });
    } else setErro(json.erro?.mensagem ?? 'Não deu para concluir agora.');
  }

  if (resultado !== null) return <p role="status">{resultado}</p>;

  return (
    <section aria-label="Revisão do documento" className="flex flex-col gap-3">
      {lote.conciliacao.tipo === 'conciliado' && <p role="status">A soma das linhas fecha com o total do documento ({lote.conciliacao.total}).</p>}
      {lote.conciliacao.tipo === 'diferenca' && <p role="alert">{lote.conciliacao.aviso}</p>}
      {lote.conciliacao.tipo === 'sem_total' && <p>O documento não trouxe um total para conferir.</p>}
      {lote.avisos.map((a) => <p key={a} className="text-sm text-texto-2">{a}</p>)}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {lote.itens.map((item) => (
          <li key={item.propostaId} className="flex flex-col gap-1 rounded-2xl bg-white p-3">
            <label className="flex min-h-11 items-start gap-2">
              <input type="checkbox" className="mt-0.5 size-5 flex-none accent-ameixa" checked={marcadas.has(item.propostaId)} disabled={item.status === 'precisa_de_dados'} onChange={() => alternar(item.propostaId)} />
              <span className="font-bold">{item.resumo || 'Linha sem resumo'}</span>
            </label>
            {item.suspeitasDuplicata.map((s) => <p key={s} className="text-sm">⚠ {s}</p>)}
            {item.faltando.map((f) => <p key={f.campo} className="text-sm">Falta: {f.pergunta}</p>)}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Botao type="button" disabled={ocupado} onClick={() => void decidir({ modo: 'todas' })}>Confirmar todas</Botao>
        <Botao type="button" disabled={ocupado || marcadas.size === 0} onClick={() => void decidir({ modo: 'selecionadas', ids: [...marcadas] })}>Confirmar selecionadas</Botao>
        <button type="button" disabled={ocupado} onClick={() => void decidir({ modo: 'descartar' })} className={BOTAO_CONTORNO}>Descartar</button>
      </div>
      {erro !== null && <p role="alert">{erro}</p>}
    </section>
  );
}
