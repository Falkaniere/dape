import { adjustForBusinessDay } from '../calendar/business-day';
import { periodOf, lastDayValid } from '../calendar/dates';
import type { Cents, Period, DateCivil } from '../types/brands';

export interface Commitment {
  id: string;
  description: string;
  value: Cents;
  recurrence: 'monthly' | 'yearly' | 'unique';
  dayDueDate: number;
  monthDueDate: number | null;
  start: DateCivil;
  end: DateCivil | null;
}

export interface PaymentCommitment {
  commitmentId: string;
  period: Period;
}

function occursInMonth(c: Commitment, comp: Period): boolean {
  switch (c.recurrence) {
    case 'monthly':
      return true;
    case 'yearly':
      return c.monthDueDate !== null && Number(comp.slice(5, 7)) === c.monthDueDate;
    case 'unique':
      return comp === periodOf(c.start);
  }
}

/**
 * Occurrence of a commitment in a period. Occurrences are not saved: the core generates them.
 * The nominal date (due day, capped at the end of the month) must fall inside [start, end];
 * the effective due date moves forward to the next business day. `paid` comes from the recorded payments.
 */
export function occurrenceCommitment(
  c: Commitment,
  comp: Period,
  payments: readonly PaymentCommitment[],
  holidays: ReadonlySet<DateCivil>,
): { due: DateCivil; value: Cents; paid: boolean } | null {
  if (!occursInMonth(c, comp)) return null;
  const nominal = lastDayValid(comp, c.dayDueDate);
  if (nominal < c.start || (c.end !== null && nominal > c.end)) return null;
  const paid = payments.some((p) => p.commitmentId === c.id && p.period === comp);
  return { due: adjustForBusinessDay(nominal, holidays), value: c.value, paid };
}
