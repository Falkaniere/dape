import type { Cents, ReferenceMonth } from '../types/brands';
import type { Bill } from './bills';

/** What a bill costs and when it is due. */
export interface BillTerms {
  amount: Cents;
  dueDay: number;
}

/** New terms, valid from a month on. */
export interface BillChange extends BillTerms {
  from: ReferenceMonth;
}

export function sameTerms(a: BillTerms, b: BillTerms): boolean {
  return a.amount === b.amount && a.dueDay === b.dueDay;
}

/** The terms in a month: the change recorded last wins in every month from its own on, also over one scheduled before it. */
export function billTerms({ amount, dueDay, changes = [] }: Bill, month: ReferenceMonth): BillTerms {
  const change = [...changes].reverse().find((c) => c.from <= month);
  return change === undefined ? { amount, dueDay } : { amount: change.amount, dueDay: change.dueDay };
}

/** The next change of terms after a month; null when they stay as they are. */
export function upcomingChange(bill: Bill, month: ReferenceMonth): BillChange | null {
  const now = billTerms(bill, month);
  const later = (bill.changes ?? []).map((c) => c.from).filter((from) => from > month).sort();
  const from = later.find((m) => !sameTerms(billTerms(bill, m), now));
  return from === undefined ? null : { from, ...billTerms(bill, from) };
}
