import type { Cents, OutlookMarks, OutlookStep } from '@dape/core';
import { fullMonth, shortMonth } from '../months';
import { markOf, plainAmount } from './wording';

interface Props {
  steps: readonly OutlookStep[];
  marks: OutlookMarks;
  index: number;
  onSelect: (index: number) => void;
}

/** The 12 months side by side, under the staircase of a wide screen (docs/redesign/screens/13-outlook-desktop.png). */
export function OutlookWideTable({ steps, marks, index, onSelect }: Props) {
  const year = steps[0]?.referenceMonth.slice(0, 4);
  const longest = Math.max(...steps.flatMap((s) => [s.inflows, s.outflows, s.endBalance]).map((a) => plainAmount(a).length));
  const size = longest > 8 ? 'text-[12px] tracking-tight xl:text-[14px]' : longest > 7 ? 'text-[14px] xl:text-[15px]' : 'text-base';
  const tint = (s: OutlookStep) => (markOf(s.referenceMonth, marks) === null ? '' : 'bg-sky');
  const row = (name: string, amountOf: (s: OutlookStep) => Cents, line: string, bold = false) => (
    <tr>
      <th scope="row" className={`${line} py-2.5 pr-2 text-left text-base whitespace-nowrap ${bold ? 'font-bold' : 'font-normal'}`}>{name}</th>
      {steps.map((s) => {
        const amount = amountOf(s);
        return <td key={s.referenceMonth} className={`${line} ${tint(s)} ${size} py-2.5 pr-1.5 text-right whitespace-nowrap ${bold ? 'font-bold' : ''} ${bold && amount < 0 ? 'text-alert' : ''}`}>{plainAmount(amount)}</td>;
      })}
    </tr>
  );
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[920px] table-fixed border-separate border-spacing-0 tabular-nums">
        <caption className="sr-only">Mês a mês, em reais</caption>
        <colgroup><col className="w-[112px]" /></colgroup>
        <thead>
          <tr>
            <th scope="col" className="text-left text-base font-bold">R$</th>
            {steps.map((s, i) => {
              const ofYear = s.referenceMonth.slice(0, 4);
              const notes = [ofYear === year ? null : ofYear, markOf(s.referenceMonth, marks)].filter((n) => n !== null);
              return (
                <th key={s.referenceMonth} scope="col" className={`${tint(s)} p-0 align-bottom font-normal`}>
                  <button
                    type="button" aria-pressed={i === index} aria-label={[fullMonth(s.referenceMonth), ...notes].join(', ')} onClick={() => onSelect(i)}
                    className={`flex min-h-13 w-full flex-col items-end justify-end border-0 bg-transparent py-1.5 pr-1.5 pl-0 text-right text-plum ${i === index ? 'shadow-[inset_0_-4px_0_var(--color-accent)]' : ''}`}
                  >
                    <strong className="text-base leading-[1.2]">{shortMonth(s.referenceMonth)}</strong>{' '}
                    {notes.length > 0 && <span className="text-[13px] leading-[1.15]">{notes.join(', ')}</span>}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {row('Entra', (s) => s.inflows, 'border-t border-line')}
          {row('Sai', (s) => s.outflows, 'border-t border-line')}
          {row('Saldo no fim', (s) => s.endBalance, 'border-t-2 border-plum', true)}
        </tbody>
      </table>
    </div>
  );
}
