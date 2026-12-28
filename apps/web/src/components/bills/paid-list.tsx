import type { MonthPayables } from '@dape/core';
import { shortBrl } from '../money';
import { BUTTON_CONTORNO } from '../styles';
import { DayBadge } from './day-badge';
import { Folded } from './folded';
import { paidSummary, payableName } from './wording';

interface Props {
  month: MonthPayables;
  disabled: boolean;
  onUndo: (transactionId: string, name: string) => void;
}

/** Undoing needs no question: the item goes back to the unpaid ones, with "Já paguei". */
export function PaidRows({ month, disabled, onUndo }: Props) {
  return (
    <ul className="m-0 list-none p-0">
      {month.paid.map((p) => {
        const name = payableName(p);
        return (
          <li key={p.transactionId} className="flex min-h-[68px] items-center gap-4 border-t border-line-light py-2.5">
            <DayBadge date={p.date} />
            <span className="flex min-w-0 flex-1 flex-col text-[17px] leading-[1.3]">
              <span className="break-words">{name}</span>{' '}<strong>{shortBrl(p.amount)}</strong>{' '}
              {p.onCard && <span className="text-[15px] text-muted">No cartão: já está na fatura, fora desta soma</span>}
            </span>
            <button type="button" disabled={disabled} aria-label={`Desfazer pagamento de ${name}`} className={`${BUTTON_CONTORNO} flex-none`} onClick={() => onUndo(p.transactionId, name)}>Desfazer</button>
          </li>
        );
      })}
    </ul>
  );
}

/** What was paid in the month, folded. */
export function PaidList(props: Props) {
  return props.month.paid.length === 0 ? null : <Folded summary={paidSummary(props.month)}><PaidRows {...props} /></Folded>;
}
