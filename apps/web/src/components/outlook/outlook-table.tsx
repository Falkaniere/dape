import type { Cents, OutlookMarks, OutlookStep } from '@dape/core';
import { fullMonth } from '../months';
import { markOf, plainAmount } from './wording';

interface Props {
  steps: readonly OutlookStep[];
  marks: OutlookMarks;
  index: number;
  onSelect: (index: number) => void;
}

/** The 12 months with what comes in, what goes out and the balance, within the width of a phone. Tapping a month shows what makes it up. */
export function OutlookTable({ steps, marks, index, onSelect }: Props) {
  const amounts = steps.flatMap((s) => [s.inflows, s.outflows, s.endBalance]).map(plainAmount);
  const longest = Math.max(...amounts.map((a) => a.length));
  const size = longest > 9 ? 'text-[13px] tracking-tight' : longest > 7 ? 'text-[14px]' : 'text-base';
  const cell = `border-t border-line-light py-1 pl-1 text-right whitespace-nowrap ${size}`;
  const year = steps[0]?.referenceMonth.slice(0, 4);
  const amount = (value: Cents) => <td className={cell}>{plainAmount(value)}</td>;
  return (
    <table className="w-full border-separate border-spacing-0 text-left tabular-nums">
      <caption className="sr-only">Mês a mês, em reais</caption>
      <thead>
        <tr>
          <th scope="col" className="py-2.5 pl-1 text-base font-bold">Mês</th>
          {['Entra', 'Sai', 'Saldo'].map((t) => <th key={t} scope="col" className="py-2.5 pl-1 text-right text-base font-bold last:pr-1">{t}</th>)}
        </tr>
      </thead>
      <tbody>
        {steps.map((s, i) => {
          const mark = markOf(s.referenceMonth, marks);
          const notes = [s.referenceMonth.slice(0, 4) === year ? null : s.referenceMonth.slice(0, 4), mark].filter((n) => n !== null).join(', ');
          return (
            <tr key={s.referenceMonth} onClick={() => onSelect(i)} className={`cursor-pointer ${i === index ? 'bg-sky' : ''}`}>
              <th scope="row" className="border-t border-line-light p-0 font-normal">
                <button type="button" aria-pressed={i === index} className="flex min-h-11 w-full flex-col items-start justify-center border-0 bg-transparent py-0.5 pl-1 text-left text-plum">
                  <strong className="text-base leading-[1.2]">{fullMonth(s.referenceMonth)}</strong>{' '}
                  {notes !== '' && <span className="text-[13px] leading-[1.2]">{notes}</span>}
                </button>
              </th>
              {amount(s.inflows)}
              {amount(s.outflows)}
              <td className={`${cell} pr-1 font-bold ${s.endBalance < 0 ? 'text-alert' : ''}`}>{plainAmount(s.endBalance)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
