import { adjustForBusinessDay } from '../calendar/business-day';
import { hasClosed, statementDates } from '../calendar/purchase-statement';
import type { HolidaysByYear, Snapshot } from '../projection/snapshot';
import { ZERO, add, cents } from '../types/brands';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';
import { statementLines } from './statement-lines';

export interface StatementDeparture {
  /** Day the money leaves the account: the payment that settled it, or the due date while it is unpaid. */
  date: CivilDate;
  /** Due date, moved to a business day. */
  dueAt: CivilDate;
  /** What was paid in all; null while the payments do not settle the statement. */
  paid: Cents | null;
  /** Paid without settling it: while the statement was still open, or only a part of it. */
  advance: Cents;
  /** What still has to be paid; negative when the statement is a credit. */
  owed: Cents;
}

/** Payments of a statement made once it had closed, the closing day included: only one of these can settle it. */
export function paymentsAfterClosing(s: Snapshot, statementId: string): Snapshot['transactions'] {
  const statement = s.statements.find((f) => f.id === statementId);
  return s.transactions.filter((t) => statement !== undefined && t.type === 'statement_payment' && t.statementId === statementId && hasClosed(statement.closesAt, t.date));
}

/**
 * When each card statement leaves the account. Only a recorded payment makes it paid, never the date: one made once it
 * closed, that with the others covers the charges, or the total the bank charged when the user said it was lower.
 */
export function statementDepartures(
  s: Snapshot, holidaysByYear: HolidaysByYear,
): (cardId: string, month: ReferenceMonth) => StatementDeparture | null {
  const payments = s.transactions.filter((t) => t.type === 'statement_payment' && t.statementId !== null);
  const totals = new Map<string, number>();
  for (const { cardId, referenceMonth, amount } of statementLines(s, holidaysByYear)) {
    const key = `${cardId}|${referenceMonth}`;
    totals.set(key, (totals.get(key) ?? 0) + amount);
  }
  return (cardId, month) => {
    const card = s.cards.find((c) => c.id === cardId);
    if (!card) return null;
    const { closesAt, dueAt: nominal, statementId } = statementDates(month, card, s.statements.filter((f) => f.cardId === cardId), holidaysByYear);
    const made = statementId === null ? [] : payments.filter((t) => t.statementId === statementId);
    const paid = add(...made.map((t) => t.totalAmount));
    const [settledOn] = made.map((t) => t.date).filter((date) => hasClosed(closesAt, date)).sort();
    const dueAt = adjustForBusinessDay(nominal, holidaysByYear(Number(nominal.slice(0, 4))));
    const total = totals.get(`${cardId}|${month}`) ?? 0;
    const reported = s.statements.find((f) => f.id === statementId)?.reportedTotal ?? null;
    const charged = settledOn === undefined || reported === null ? total : Math.min(total, reported);
    if (settledOn !== undefined && paid >= charged) return { date: settledOn, dueAt, paid, advance: ZERO, owed: ZERO };
    // An advance larger than the statement is not money coming back: the bank keeps it as credit.
    return { date: dueAt, dueAt, paid: null, advance: paid, owed: cents(paid > 0 ? Math.max(0, charged - paid) : total) };
  };
}
