import { referenceMonthOf } from '../calendar/dates';
import { anchorDate } from '../projection/balances';
import { calculatedStatements } from '../projection/effects';
import type { HolidaysByYear, Snapshot } from '../projection/snapshot';
import { cents } from '../types/brands';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';
import { statementDepartures } from './statement-departures';

export interface UnpaidStatement {
  cardId: string;
  referenceMonth: ReferenceMonth;
  statementId: string | null;
  closesAt: CivilDate;
  /** Due date, moved to a business day. */
  dueAt: CivilDate;
  /** Cash account that pays it. */
  accountId: string;
  /** What is still to be paid: the charges minus what was paid in advance. */
  owed: Cents;
}

/** Statements with something to pay and no payment that settles them, paid from a cash account. The open one is included. */
export function unpaidStatements(s: Snapshot, holidaysByYear: HolidaysByYear): UnpaidStatement[] {
  const departure = statementDepartures(s, holidaysByYear);
  const cash = new Set(s.accounts.filter((a) => a.inCash).map((a) => a.id));
  const accountOf = new Map(s.cards.map((c) => [c.id, c.paymentAccountId]));
  return calculatedStatements(s, holidaysByYear)
    .flatMap(({ cardId, referenceMonth, statementId, closesAt, total }): UnpaidStatement[] => {
      const leaves = departure(cardId, referenceMonth);
      const accountId = accountOf.get(cardId);
      if (leaves === null || leaves.paid !== null || accountId === undefined || !cash.has(accountId)) return [];
      const owed = total - leaves.advance;
      return owed > 0 ? [{ cardId, referenceMonth, statementId, closesAt, dueAt: leaves.dueAt, accountId, owed: cents(owed) }] : [];
    })
    .sort((a, b) => (a.dueAt < b.dueAt ? -1 : a.dueAt > b.dueAt ? 1 : 0));
}

/**
 * Due this month up to the reported balance, without a payment. The balance may already have it, but only the user knows:
 * until they answer, it still leaves the cash (the same rule as the bills). One that cannot be marked as paid is left out.
 */
export function overdueStatements(s: Snapshot, today: CivilDate, holidaysByYear: HolidaysByYear): UnpaidStatement[] {
  return unpaidStatements(s, holidaysByYear).filter((f) => {
    const anchor = anchorDate(s, f.accountId, today);
    return f.statementId !== null && anchor !== null && f.dueAt <= anchor && referenceMonthOf(f.dueAt) === referenceMonthOf(today);
  });
}

/** What the projection takes from the cash: the overdue ones and the ones due after the reported balance. */
export function leavingStatements(s: Snapshot, today: CivilDate, holidaysByYear: HolidaysByYear): UnpaidStatement[] {
  const overdue = new Set(overdueStatements(s, today, holidaysByYear).map((f) => f.statementId));
  return unpaidStatements(s, holidaysByYear).filter((f) => {
    const anchor = anchorDate(s, f.accountId, today);
    return (f.statementId !== null && overdue.has(f.statementId)) || (anchor !== null && f.dueAt > anchor);
  });
}
