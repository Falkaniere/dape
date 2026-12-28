import { adjustForBusinessDay } from '../calendar/business-day';
import { statementDates } from '../calendar/purchase-statement';
import type { HolidaysByYear, Snapshot } from '../projection/snapshot';
import { ZERO, add } from '../types/brands';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';

export interface StatementDeparture {
  /** Day the money leaves the account: the payment that settled it, or the due date while it is unpaid. */
  date: CivilDate;
  /** Due date, moved to a business day. */
  dueAt: CivilDate;
  /** What was paid in all; null while no payment made after the closing settles the statement. */
  paid: Cents | null;
  /** Paid while the statement was still open: it does not settle it, because it keeps receiving purchases. */
  advance: Cents;
}

/** When each card statement leaves the account. Only a recorded payment makes it paid, never the date. */
export function statementDepartures(
  s: Snapshot, holidaysByYear: HolidaysByYear,
): (cardId: string, month: ReferenceMonth) => StatementDeparture | null {
  const payments = s.transactions.filter((t) => t.type === 'statement_payment' && t.statementId !== null);
  return (cardId, month) => {
    const card = s.cards.find((c) => c.id === cardId);
    if (!card) return null;
    const { closesAt, dueAt: nominal, statementId } = statementDates(month, card, s.statements.filter((f) => f.cardId === cardId), holidaysByYear);
    const made = statementId === null ? [] : payments.filter((t) => t.statementId === statementId);
    const total = add(...made.map((t) => t.totalAmount));
    const [settledOn] = made.map((t) => t.date).filter((date) => date > closesAt).sort();
    const dueAt = adjustForBusinessDay(nominal, holidaysByYear(Number(nominal.slice(0, 4))));
    return settledOn === undefined ? { date: dueAt, dueAt, paid: null, advance: total } : { date: settledOn, dueAt, paid: total, advance: ZERO };
  };
}
