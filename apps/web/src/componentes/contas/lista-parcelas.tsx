import { formatarBR } from '@dape/core';
import type { ResumoParcelas } from '@/server/casos-de-uso/obter-contas-a-pagar';
import { mesPorExtenso } from '@dape/core';

export function ListaParcelas({ parcelas }: { parcelas: ResumoParcelas }) {
  if (parcelas.itens.length === 0) return null;
  return (
    <section aria-labelledby="titulo-parcelas" className="flex flex-col gap-3">
      <h2 id="titulo-parcelas" className="font-titulo text-xl font-bold">Parcelas</h2>
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <p className="font-bold">{parcelas.titulo}: {formatarBR(parcelas.totalMensal)} por mês</p>
        {parcelas.mesSemParcelas && <p className="text-sm text-[var(--cor-texto-2)]">Em {mesPorExtenso(parcelas.mesSemParcelas)} não sobra nenhuma parcela.</p>}
        <ul className="mt-2 flex flex-col gap-1">
          {parcelas.itens.map((i) => (
            <li key={i.lancamentoId} className="flex justify-between">
              <span>{i.descricao} · acaba em {mesPorExtenso(i.fimEm)} ({i.restantes} restantes)</span>
              <span>{formatarBR(i.valorParcela)}</span>
            </li>
          ))}
        </ul>
        <ol aria-label="Linha do tempo das parcelas" className="mt-3 flex gap-1 text-xs">
          {parcelas.linhaDoTempo.map((m) => (
            <li key={m.competencia} data-ativos={m.ativos.length}>{m.competencia.slice(5)}:{m.ativos.length}</li>
          ))}
        </ol>
      </div>
    </section>
  );
}
