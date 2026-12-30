import type { CivilDate, Payable } from '@dape/core';
import { shortBrl } from '../money';
import { BUTTON_CONTORNO } from '../styles';
import { DayBadge } from './day-badge';
import { payableNote, payableTitle } from './wording';

/** One thing to pay: the day, what it is, how much, and "Já paguei" when there is a payment to record. */
export function PayableRow({ item, today, onPay }: { item: Payable; today: CivilDate; onPay: () => void }) {
  const note = payableNote(item, today);
  const name = payableTitle(item, today);
  return (
    <li className="flex min-h-[76px] items-center gap-4 border-t border-line-light py-3">
      <DayBadge date={item.dueAt} />{' '}
      <span className="flex min-w-0 flex-1 flex-col text-[17px] leading-[1.3]">
        <span className="break-words">{name}</span>{' '}
        <strong>{shortBrl(item.amount)}</strong>{' '}
        {note !== null && <span className="text-[15px] text-muted">{note}</span>}
      </span>
      {item.canPay && <button type="button" aria-label={`Já paguei ${name}`} className={`${BUTTON_CONTORNO} h-12 flex-none rounded-[14px]`} onClick={onPay}>Já paguei</button>}
    </li>
  );
}
