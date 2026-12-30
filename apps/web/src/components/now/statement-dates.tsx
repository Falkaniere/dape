import type { StatementHighlight } from '@/server/use-cases/get-now';
import { dayAndMonth, weekdayDayAndMonth } from '../day-wording';
import { shortBrl } from '../money';

function datesOf({ closesAt, dueAt, paidWith }: StatementHighlight['statements'][number]): string {
  const salary = paidWith?.type === 'fixed' ? ` e é paga com o salário do dia ${paidWith.day}` : '';
  return `echa ${weekdayDayAndMonth(closesAt)}. Vence ${dayAndMonth(dueAt)}${salary}.`;
}

/** When each statement closes and is due, and whether the money arrives in time. */
export function StatementDates({ highlight: { statements, closedStatements, dueDateShortfall } }: { highlight: StatementHighlight }) {
  const several = statements.length + closedStatements.length > 1;
  return (
    <div className="flex flex-col gap-1.5 text-[15px] leading-[1.35] text-muted">
      {statements.map((x) => <p key={`${x.cardName}-${x.closesAt}`} className="m-0">{several ? `${x.cardName}: f${datesOf(x)}` : `F${datesOf(x)}`}</p>)}
      {closedStatements.map((x) => <p key={`${x.cardName}-${x.dueAt}`} className="m-0">{x.cardName}: {x.partlyPaid ? 'já fechou e ainda faltam' : 'já fechou em'} {shortBrl(x.amount)}. {x.overdue ? 'Venceu' : 'Vence'} {dayAndMonth(x.dueAt)}.</p>)}
      {dueDateShortfall > 0 && (
        <p className="m-0 text-plum">No vencimento ainda faltam {shortBrl(dueDateShortfall)}: parte do dinheiro do mês só entra depois.</p>
      )}
    </div>
  );
}
