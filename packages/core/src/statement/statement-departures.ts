import { adjustForBusinessDay } from '../calendar/business-day';
import { statementDates } from '../calendar/purchase-statement';
import type { HolidaysByYear, Snapshot } from '../projection/snapshot';
import { add } from '../types/brands';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';

export interface StatementDeparture {
  /** Day the money leaves the account: the first payment, or the due date (business day) while it is unpaid. */
  date: CivilDate;
  /** What was paid; null while the user has not confirmed a payment. */
  paid: Cents | null;
}

/** When each card statement leaves the account. Only a recorded payment makes it paid, never the date. */
export function statementDepartures(
  s: Snapshot, holidaysByYear: HolidaysByYear,
): (cardId: string, month: ReferenceMonth) => StatementDeparture | null {
  const payments = s.transactions.filter((t) => t.type === 'statement_payment' && t.statementId !== null);
  return (cardId, month) => {
    const card = s.cards.find((c) => c.id === cardId);
    if (!card) return null;
    const { dueAt, statementId } = statementDates(month, card, s.statements.filter((f) => f.cardId === cardId), holidaysByYear);
    const made = statementId === null ? [] : payments.filter((t) => t.statementId === statementId);
    const [first] = made.map((t) => t.date).sort();
    return first === undefined
      ? { date: adjustForBusinessDay(dueAt, holidaysByYear(Number(dueAt.slice(0, 4)))), paid: null }
      : { date: first, paid: add(...made.map((t) => t.totalAmount)) };
  };
}
