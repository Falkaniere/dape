import Link from 'next/link';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { estimateInWords } from '../money-screen/wording';
import { shortBrl } from '../money';
import { WarningIcon } from './icons';
import { monthName } from './wording';

/** The ceiling is about the month of the statement: the money may run out before it. */
export function MonthShortfall({ highlight: { monthShortfall, referenceMonth, statements, closedStatements } }: { highlight: StatementHighlight }) {
  if (monthShortfall === null) return null;
  const { referenceMonth: month, endBalance, estimate } = monthShortfall;
  const due = statements.length + closedStatements.length === 1 ? 'da fatura que vence' : 'das faturas que vencem';
  return (
    <div className="flex gap-3 rounded-2xl border-2 border-alert bg-white px-4 pt-3">
      <span className="text-alert"><WarningIcon /></span>
      <div className="flex flex-col">
        <p className="m-0 text-[17px] leading-[1.35] font-bold text-alert">Vai faltar dinheiro em {monthName(month)}</p>
        <p className="m-0 pt-0.5 text-base leading-[1.4]">
          O mês termina em <strong className="whitespace-nowrap text-alert">{shortBrl(endBalance)}</strong>. O teto acima é {due} em {monthName(referenceMonth)}.
        </p>
        {estimate > 0 && <p className="m-0 pt-1 text-[14px] leading-[1.35] text-muted">{estimateInWords(estimate)}</p>}
        <Link href="/outlook" className="flex min-h-11 items-center self-start text-[15px] text-plum underline underline-offset-[3px]">Ver a projeção</Link>
      </div>
    </div>
  );
}
