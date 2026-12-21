import { formatarBR } from '@dape/core';
import type { PeriodoAPagar } from '@/server/casos-de-uso/obter-contas-a-pagar';

/** Contas a pagar por período (docs/telas/Contas.dc.html): dia grande, dia da semana, descrição e valor. */
export function ListaContasAPagar({ periodos }: { periodos: PeriodoAPagar[] }) {
  return (
    <section aria-labelledby="titulo-a-pagar" className="flex flex-col gap-5">
      <h2 id="titulo-a-pagar" className="m-0 font-titulo text-[26px] font-bold">Contas a pagar</h2>
      {periodos.length === 0 && <p className="text-texto-2">Nada a pagar por enquanto.</p>}
      {periodos.map((p) => (
        <div key={p.titulo}>
          <div className="mb-2 flex justify-between gap-3 text-[17px] font-bold">
            <h3 className="m-0 text-[17px] font-bold">{p.titulo}</h3>
            <span>{formatarBR(p.total)}</span>
          </div>
          <ul className="m-0 flex list-none flex-col p-0">
            {p.itens.map((i) => (
              <li key={`${i.compromissoId}-${i.vence}`} className="flex min-h-[54px] items-center gap-3.5 border-t border-linha py-1.5">
                <span className="w-[34px] flex-none text-center leading-[1.1]">
                  <span className="block font-titulo text-xl font-bold">{i.dia}</span>{' '}
                  <span className="text-[13px] text-texto-2">{i.diaDaSemana}</span>
                </span>
                <span className="flex-1 text-[17px] leading-[1.25]">{i.descricao}</span>
                <span className="text-[17px] font-bold whitespace-nowrap">{formatarBR(i.valor)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
