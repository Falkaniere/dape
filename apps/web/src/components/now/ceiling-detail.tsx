import { addMonths, cents } from '@dape/core';
import type { Cents } from '@dape/core';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { shortBrl } from '../money';
import { useWide } from '../use-wide';
import { ChevronIcon } from './icons';
import { monthName } from './wording';

const ESTIMATE = ' (com estimativa)';

function rowsOf({ ceilingParts, estimatedInCeiling, dueThisMonth, referenceMonth }: StatementHighlight): { label: string; amount: Cents }[] {
  const estimated = (part: Cents) => (part > 0 ? ESTIMATE : '');
  const month = monthName(referenceMonth);
  const outflows = { label: `Contas e outras saídas${estimated(estimatedInCeiling.otherOutflows)}`, amount: cents(-ceilingParts.otherOutflows) };
  if (dueThisMonth) {
    return [{ label: 'Último saldo informado', amount: ceilingParts.previousBalance }, { label: `Entra em ${month} depois disso`, amount: ceilingParts.income }, outflows];
  }
  const previous = `Saldo no fim de ${monthName(addMonths(referenceMonth, -1))}${estimated(estimatedInCeiling.previousBalance)}`;
  return [{ label: `Entra em ${month}`, amount: ceilingParts.income }, { label: previous, amount: ceilingParts.previousBalance }, outflows];
}

/** The ceiling, opening on the sum that gives it. On a computer there is room for it, so it starts open. */
export function CeilingDetail({ highlight }: { highlight: StatementHighlight }) {
  const { ceiling } = highlight;
  return (
    <details open={useWide()} className="group border-y border-line">
      <summary className="flex min-h-13 cursor-pointer list-none items-center gap-3 py-2 [&::-webkit-details-marker]:hidden">
        <span className="flex-1">
          <span className="flex flex-wrap justify-between gap-x-3 text-[17px] font-bold"><span>Teto da fatura</span><span>{shortBrl(ceiling)}</span></span>
          <span className="block text-[14px] text-muted">O máximo que a fatura pode ter sem faltar dinheiro</span>
        </span>
        <ChevronIcon className="group-open:rotate-180" />
      </summary>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 pb-4 text-[15px]">
        {rowsOf(highlight).map((r) => <li key={r.label} className="flex justify-between gap-3"><span>{r.label}</span>{' '}<span className="whitespace-nowrap">{shortBrl(r.amount)}</span></li>)}
        <li className="flex justify-between gap-3 border-t border-line pt-2 font-bold"><span>Teto da fatura</span>{' '}<span className="whitespace-nowrap">{shortBrl(ceiling)}</span></li>
      </ul>
    </details>
  );
}
