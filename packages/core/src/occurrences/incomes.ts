import { referenceMonthOf, lastDay, lastValidDay } from '../calendar/dates';
import { cents } from '../types/brands';
import type { Cents, ReferenceMonth, CivilDate } from '../types/brands';

export interface Income {
  id: string;
  type: 'fixed' | 'one_off' | 'variable';
  amount: Cents | null;
  floor: Cents | null;
  day: number | null;
  referenceMonth: ReferenceMonth | null;
  start: CivilDate;
  end: CivilDate | null;
  /** Name the user gave it. No calculation depends on it. */
  description?: string;
}

export interface Receipt {
  incomeId: string;
  referenceMonth: ReferenceMonth;
  amount: Cents;
  date: CivilDate;
}

export interface MonthIncome {
  amount: Cents;
  date: CivilDate;
  source: 'confirmed' | 'floor' | 'received';
  divergence: Cents | null;
}

function activeInMonth(r: Income, comp: ReferenceMonth): boolean {
  if (comp < referenceMonthOf(r.start)) return false;
  if (r.end !== null && comp > referenceMonthOf(r.end)) return false;
  return r.type !== 'one_off' || r.referenceMonth === comp;
}

/** Expected amount and source in the month, without a receipt. Unconfirmed income never enters (variable only by its floor). */
function expected(r: Income): { amount: Cents; source: 'confirmed' | 'floor' } | null {
  if (r.type === 'variable') return r.floor === null ? null : { amount: r.floor, source: 'floor' };
  return r.amount === null ? null : { amount: r.amount, source: 'confirmed' };
}

/**
 * Income for a reference month.
 * - fixed: the declared amount, or the received one (with `divergence` = received − declared, null if equal);
 * - one-off: only in the registered reference month;
 * - variable: the floor (0 changes nothing), or what was actually received.
 * Without `day`, the entry considers the last day of the month (conservative for cash).
 */
export function monthIncome(r: Income, comp: ReferenceMonth, receipts: readonly Receipt[]): MonthIncome | null {
  if (!activeInMonth(r, comp)) return null;
  const forecast = expected(r);
  if (forecast === null) return null;

  const received = receipts.find((x) => x.incomeId === r.id && x.referenceMonth === comp);
  if (received) {
    const difference = received.amount - forecast.amount;
    return {
      amount: received.amount,
      date: received.date,
      source: 'received',
      divergence: difference === 0 ? null : cents(difference),
    };
  }
  const date = r.day === null ? lastDay(comp) : lastValidDay(comp, r.day);
  return { amount: forecast.amount, date, source: forecast.source, divergence: null };
}
