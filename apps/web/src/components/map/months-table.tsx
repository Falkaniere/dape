import { formatBrl, monthInWords, monthTotals } from '@dape/core';
import type { Step } from '@dape/core';
import { shortMonth } from '../months';

const MONTHS_SHOWN = 6;
const CELL = 'border-t border-line py-2.5 pl-2 text-right whitespace-nowrap';

function MonthRow({ step }: { step: Step }) {
  const { inflows, outflows, leftover } = monthTotals(step);
  const short = leftover < 0;
  return (
    <tr>
      <th scope="row" className="border-t border-line py-2.5 font-normal whitespace-nowrap">
        <span aria-hidden="true" className="sm:hidden">{shortMonth(step.referenceMonth)}</span>
        <span className="max-sm:sr-only">{monthInWords(step.referenceMonth)}</span>
      </th>
      <td className={CELL}>{formatBrl(inflows)}</td>
      <td className={CELL}>{formatBrl(outflows)}</td>
      <td data-short={short || undefined} className={`${CELL} font-bold ${short ? 'text-alert' : ''}`}>{formatBrl(leftover)}</td>
    </tr>
  );
}

/** Whether each of the next months closes: what comes in, what goes out and what is left. The chart above answers when the user gets out. */
export function MonthsTable({ steps }: { steps: readonly Step[] }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-left text-[13px] tabular-nums min-[390px]:text-[15px]">
          <caption className="sr-only">Mês a mês</caption>
          <thead>
            <tr>
              <th scope="col" className="pb-2.5 font-bold">Mês</th>
              {['Entra', 'Sai', 'Sobra'].map((t) => <th key={t} scope="col" className="pb-2.5 pl-2 text-right font-bold">{t}</th>)}
            </tr>
          </thead>
          <tbody>{steps.slice(0, MONTHS_SHOWN).map((s) => <MonthRow key={s.referenceMonth} step={s} />)}</tbody>
        </table>
      </div>
      <p className="m-0 text-[15px] leading-[1.4] text-muted">
        A sobra vai para as dívidas ou fica guardada. Neste mês, o gasto por dia conta só de hoje em diante.
      </p>
    </div>
  );
}
