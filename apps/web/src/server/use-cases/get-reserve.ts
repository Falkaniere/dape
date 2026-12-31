import { accountToday, add, anchorDate, billTerms, referenceMonthOf } from '@dape/core';
import type { Cents, CivilDate, Snapshot } from '@dape/core';

export interface MoneyAccount {
  id: string;
  name: string;
  /** Null while the user has not reported one. */
  balance: Cents | null;
  /** Day of the last reported balance. */
  updatedAt: CivilDate | null;
  inCash: boolean;
}

export interface Reserve {
  accounts: MoneyAccount[];
  /** Null without a reserve account, or while one of them has no reported balance. */
  saved: Cents | null;
  /** One month of bills; null without any. */
  goal: Cents | null;
}

export function describeAccount(s: Snapshot, today: CivilDate, { id, name, inCash }: Snapshot['accounts'][number]): MoneyAccount {
  return { id, name, inCash, balance: accountToday(s, id, today), updatedAt: anchorDate(s, id, today) };
}

/** What the bills still in force cost every month. */
export function monthlyBills(s: Snapshot, today: CivilDate): Cents {
  return add(...s.bills.filter((b) => b.recurrence === 'monthly' && (b.end === null || b.end >= today)).map((b) => billTerms(b, referenceMonthOf(today)).amount));
}

/** The money kept aside: out of every projection. */
export function getReserve(s: Snapshot, today: CivilDate): Reserve {
  const accounts = s.accounts.filter((a) => a.type === 'reserve').map((a) => describeAccount(s, today, a));
  const known = accounts.map((a) => a.balance).filter((b) => b !== null);
  const goal = monthlyBills(s, today);
  return { accounts, saved: accounts.length === 0 || known.length < accounts.length ? null : add(...known), goal: goal === 0 ? null : goal };
}
