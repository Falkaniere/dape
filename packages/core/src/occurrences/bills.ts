import { adjustForBusinessDay } from '../calendar/business-day';
import { referenceMonthOf, lastValidDay } from '../calendar/dates';
import type { Cents, ReferenceMonth, CivilDate } from '../types/brands';
import { billTerms } from './bill-terms';
import type { BillChange } from './bill-terms';

export interface Bill {
  id: string;
  description: string;
  amount: Cents;
  recurrence: 'monthly' | 'yearly' | 'once';
  dueDay: number;
  dueMonth: number | null;
  start: CivilDate;
  end: CivilDate | null;
  /** New amount or day from a month on, in the order they were recorded. `amount` and `dueDay` are the registered ones. */
  changes?: readonly BillChange[];
}

export interface BillPayment {
  billId: string;
  referenceMonth: ReferenceMonth;
}

function occursInMonth(c: Bill, comp: ReferenceMonth): boolean {
  switch (c.recurrence) {
    case 'monthly':
      return true;
    case 'yearly':
      return c.dueMonth !== null && Number(comp.slice(5, 7)) === c.dueMonth;
    case 'once':
      return comp === referenceMonthOf(c.start);
  }
}

/**
 * Occurrence of a bill in a reference month. Occurrences are not stored: the core generates them.
 * It occurs from the reference month of `start` on (a bill registered on the 27th that is due on the 10th belongs to
 * that month too), and the nominal date (due day, capped at the end of the month) must not be after `end`;
 * the effective due date moves forward to the next business day. `paid` comes from the recorded payments.
 */
export function billOccurrence(
  c: Bill,
  comp: ReferenceMonth,
  payments: readonly BillPayment[],
  holidays: ReadonlySet<CivilDate>,
): { due: CivilDate; amount: Cents; paid: boolean } | null {
  if (!occursInMonth(c, comp)) return null;
  const { amount, dueDay } = billTerms(c, comp);
  const nominal = lastValidDay(comp, dueDay);
  if (comp < referenceMonthOf(c.start) || (c.end !== null && nominal > c.end)) return null;
  const paid = payments.some((p) => p.billId === c.id && p.referenceMonth === comp);
  return { due: adjustForBusinessDay(nominal, holidays), amount, paid };
}
