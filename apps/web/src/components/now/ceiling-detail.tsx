import { addMonths, cents } from '@dape/core';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { shortBrl } from '../money';
import { ChevronIcon } from './icons';
import { monthName } from './wording';

/** The ceiling, opening on the sum that gives it. */
export function CeilingDetail({ highlight: { ceiling, ceilingParts, referenceMonth } }: { highlight: StatementHighlight }) {
  const rows = [
    { label: `Entra em ${monthName(referenceMonth)}`, amount: ceilingParts.income },
    { label: `Saldo no fim de ${monthName(addMonths(referenceMonth, -1))}`, amount: ceilingParts.previousBalance },
    { label: 'Contas e outras saídas', amount: cents(-ceilingParts.otherOutflows) },
  ];
  return (
    <details className="group border-y border-line">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
        <span className="flex-1">
          <span className="flex flex-wrap justify-between gap-x-3 text-[17px] font-bold"><span>Teto da fatura</span><span>{shortBrl(ceiling)}</span></span>
          <span className="block text-[14px] text-muted">O máximo que a fatura pode ter sem faltar dinheiro</span>
        </span>
        <ChevronIcon className="group-open:rotate-180" />
      </summary>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 pb-4 text-[15px]">
        {rows.map((r) => <li key={r.label} className="flex justify-between gap-3"><span>{r.label}</span>{' '}<span className="whitespace-nowrap">{shortBrl(r.amount)}</span></li>)}
        <li className="flex justify-between gap-3 border-t border-line pt-2 font-bold"><span>Teto da fatura</span>{' '}<span className="whitespace-nowrap">{shortBrl(ceiling)}</span></li>
      </ul>
      {ceilingParts.accountEstimate > 0 && (
        <p className="m-0 pb-4 text-[14px] text-muted">Inclui a estimativa de {shortBrl(ceilingParts.accountEstimate)} de gastos fora do cartão.</p>
      )}
    </details>
  );
}
