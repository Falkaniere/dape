import { formatarBR } from '@dape/core';
import type { PeriodoAPagar } from '@/server/casos-de-uso/obter-contas-a-pagar';

export function ListaContasAPagar({ periodos }: { periodos: PeriodoAPagar[] }) {
  return (
    <section aria-labelledby="titulo-a-pagar" className="flex flex-col gap-4">
      <h2 id="titulo-a-pagar" className="font-titulo text-xl font-bold">Contas a pagar</h2>
      {periodos.length === 0 && <p className="text-[var(--cor-texto-2)]">Nada a pagar por enquanto.</p>}
      {periodos.map((p) => (
        <div key={p.titulo} className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex justify-between font-bold">
            <h3>{p.titulo}</h3>
            <span>{formatarBR(p.total)}</span>
          </div>
          <ul className="mt-2 flex flex-col gap-1">
            {p.itens.map((i) => (
              <li key={`${i.compromissoId}-${i.vence}`} className="flex justify-between">
                <span>{i.dia} {i.diaDaSemana} · {i.descricao}</span>
                <span>{formatarBR(i.valor)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
