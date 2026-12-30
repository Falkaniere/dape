import { referenceMonthOf } from '../calendar/dates';
import { anchorDate } from '../projection/balances';
import { calculatedStatements } from '../projection/effects';
import type { HolidaysByYear, Snapshot } from '../projection/snapshot';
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
  /** What is still to be paid: the charges minus what was already paid. */
  owed: Cents;
}

/** Statements with something still to pay, paid from a cash account. The open one is included. */
export function unpaidStatements(s: Snapshot, holidaysByYear: HolidaysByYear): UnpaidStatement[] {
  const departure = statementDepartures(s, holidaysByYear);
  const cash = new Set(s.accounts.filter((a) => a.inCash).map((a) => a.id));
  const accountOf = new Map(s.cards.map((c) => [c.id, c.paymentAccountId]));
  return calculatedStatements(s, holidaysByYear)
    .flatMap(({ cardId, referenceMonth, statementId, closesAt }): UnpaidStatement[] => {
      const leaves = departure(cardId, referenceMonth);
      const accountId = accountOf.get(cardId);
      if (leaves === null || leaves.owed <= 0 || accountId === undefined || !cash.has(accountId)) return [];
      return [{ cardId, referenceMonth, statementId, closesAt, dueAt: leaves.dueAt, accountId, owed: leaves.owed }];
    })
    .sort((a, b) => (a.dueAt < b.dueAt ? -1 : a.dueAt > b.dueAt ? 1 : 0));
}

/** Month of the first balance the user reported for the account: the app only knows what happened from there on. */
function firstBalanceMonth(s: Snapshot, accountId: string): ReferenceMonth | null {
  const [first] = s.reportedBalances.filter((b) => b.accountId === accountId).map((b) => b.date).sort();
  return first === undefined ? null : referenceMonthOf(first);
}

/** Month an unpaid statement leaves the cash: the one it is due or, when that is over, the current one. */
export function leavingMonth(dueAt: CivilDate, today: CivilDate): ReferenceMonth {
  const [due, current] = [referenceMonthOf(dueAt), referenceMonthOf(today)];
  return due < current ? current : due;
}

/**
 * Due up to the reported balance and not paid, in this month or in one that is over. The balance may already have it, but
 * only the user knows: until they answer, it still leaves the cash. One that cannot be marked as paid is left out, and so
 * is one from before the first reported balance: it is history from before the app, not something that was forgotten.
 */
export function overdueStatements(s: Snapshot, today: CivilDate, holidaysByYear: HolidaysByYear): UnpaidStatement[] {
  return unpaidStatements(s, holidaysByYear).filter((f) => {
    const anchor = anchorDate(s, f.accountId, today);
    return f.statementId !== null && anchor !== null && f.dueAt <= anchor && referenceMonthOf(f.dueAt) >= (firstBalanceMonth(s, f.accountId) as ReferenceMonth);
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
