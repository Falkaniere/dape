import { formatarBR, mesPorExtenso } from '@dape/core';
import type { Degrau } from '@dape/core';

const CELULA = 'border-t border-linha px-2 py-2.5 text-right whitespace-nowrap';

/** Tabela mês a mês (docs/telas/Computador.dc.html): números alinhados à direita; em tela estreita, rola dentro da caixa. */
export function TabelaMeses({ degraus }: { degraus: readonly Degrau[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] border-separate border-spacing-0 text-left text-[15px] tabular-nums">
        <caption className="sr-only">Mês a mês</caption>
        <thead>
          <tr>
            <th scope="col" className="pr-2 pb-2.5 font-bold">Mês</th>
            {['Entra', 'Contas', 'Caixa', 'Posição'].map((t) => <th key={t} scope="col" className="px-2 pb-2.5 text-right font-bold">{t}</th>)}
          </tr>
        </thead>
        <tbody>
          {degraus.slice(0, 24).map((d) => (
            <tr key={d.competencia}>
              <th scope="row" className="border-t border-linha py-2.5 pr-2 font-normal whitespace-nowrap">{mesPorExtenso(d.competencia)}</th>
              <td className={CELULA}>{formatarBR(d.entradas)}</td>
              <td className={CELULA}>{formatarBR((d.compromissos + d.faturasPagas + d.outrasSaidas) as never)}</td>
              <td className={CELULA}>{formatarBR(d.caixaFimMes)}</td>
              <td className={`${CELULA} font-bold`}>{formatarBR(d.posicaoFimMes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
