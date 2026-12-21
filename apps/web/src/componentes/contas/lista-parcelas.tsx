import { formatarBR, mesPorExtenso } from '@dape/core';
import type { ResumoParcelas } from '@/server/casos-de-uso/obter-contas-a-pagar';
import { mesCurto } from '../meses';

/** Parcelas num cartão céu (docs/telas/Contas.dc.html): uma barra por parcela, do mês atual até o mês em que acaba. */
export function ListaParcelas({ parcelas }: { parcelas: ResumoParcelas }) {
  if (parcelas.itens.length === 0) return null;
  const meses = Math.max(1, parcelas.linhaDoTempo.length);
  const largura = (restantes: number) => `${Math.round((Math.min(restantes, meses) / meses) * 10000) / 100}%`;
  return (
    <section aria-labelledby="titulo-parcelas" className="flex flex-col gap-3">
      <h2 id="titulo-parcelas" className="m-0 font-titulo text-xl font-bold">Parcelas</h2>
      <div className="flex flex-col gap-3 rounded-2xl bg-ceu p-4">
        {parcelas.mesSemParcelas && (
          <p className="m-0 font-titulo text-xl leading-[1.2] font-bold">Em {mesPorExtenso(parcelas.mesSemParcelas)} não sobra nenhuma parcela.</p>
        )}
        <p className="m-0 text-[15px] leading-[1.4]">{parcelas.titulo}: {formatarBR(parcelas.totalMensal)} por mês</p>
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {parcelas.itens.map((i) => (
            <li key={i.lancamentoId} className="flex flex-col gap-1">
              <div className="flex justify-between gap-3 text-[15px]">
                <span>{i.descricao} · acaba em {mesPorExtenso(i.fimEm)} ({i.restantes} restantes)</span>
                <span className="font-bold whitespace-nowrap">{formatarBR(i.valorParcela)}</span>
              </div>
              <div className="h-3 rounded-md bg-ceu-3/50">
                <div data-barra={i.lancamentoId} className="h-3 rounded-md bg-ameixa" style={{ width: largura(i.restantes) }} />
              </div>
            </li>
          ))}
        </ul>
        <ol aria-label="Linha do tempo das parcelas" className="m-0 grid list-none p-0 text-center text-xs" style={{ gridTemplateColumns: `repeat(${meses}, minmax(0, 1fr))` }}>
          {parcelas.linhaDoTempo.map((m) => (
            <li key={m.competencia} data-ativos={m.ativos.length} aria-label={`${mesPorExtenso(m.competencia)}: ${m.ativos.length} parcela(s)`}>{mesCurto(m.competencia)}</li>
          ))}
        </ol>
      </div>
    </section>
  );
}
