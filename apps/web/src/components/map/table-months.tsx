import { formatBR, monthBySpelledOut } from '@dape/core';
import type { Step } from '@dape/core';

const Cell = 'border-t border-line px-2 py-2.5 text-right whitespace-nowrap';

/** Month-by-month table (docs/telas/Computador.dc.html): right-aligned numbers; on a narrow screen, it scrolls inside the box. */
export function TableMonths({ steps }: { steps: readonly Step[] }) {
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
          {steps.slice(0, 24).map((d) => (
            <tr key={d.period}>
              <th scope="row" className="border-t border-line py-2.5 pr-2 font-normal whitespace-nowrap">{monthBySpelledOut(d.period)}</th>
              <td className={Cell}>{formatBR(d.inputs)}</td>
              <td className={Cell}>{formatBR((d.commitments + d.invoicesPaid + d.otherOutflows) as never)}</td>
              <td className={Cell}>{formatBR(d.cashEndMonth)}</td>
              <td className={`${Cell} font-bold`}>{formatBR(d.positionEndMonth)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
