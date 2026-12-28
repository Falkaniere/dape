import { cents, formatBrl, monthInWords } from '@dape/core';
import type { Step } from '@dape/core';

const CELULA = 'border-t border-line px-2 py-2.5 text-right whitespace-nowrap';

/** Month-by-month table (docs/screens/desktop.dc.html), with the whole month even when part of it is already in the balance: right-aligned numbers; on a narrow screen it scrolls inside the box. */
export function MonthsTable({ steps }: { steps: readonly Step[] }) {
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
            <tr key={d.referenceMonth}>
              <th scope="row" className="border-t border-line py-2.5 pr-2 font-normal whitespace-nowrap">{monthInWords(d.referenceMonth)}</th>
              <td className={CELULA}>{formatBrl(cents(d.inflows + d.settledInflows))}</td>
              <td className={CELULA}>{formatBrl(cents(d.bills + d.paidStatements + d.otherOutflows + d.settledOutflows))}</td>
              <td className={CELULA}>{formatBrl(d.monthEndCash)}</td>
              <td className={`${CELULA} font-bold`}>{formatBrl(d.monthEndPosition)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
