import { periodOf, lastDay, lastDayValid } from '../calendar/dates';
import { cents } from '../types/brands';
import type { Cents, Period, DateCivil } from '../types/brands';

export interface Income {
  id: string;
  type: 'fixed' | 'oneOff' | 'variable';
  value: Cents | null;
  floor: Cents | null;
  day: number | null;
  period: Period | null;
  start: DateCivil;
  end: DateCivil | null;
}

export interface Receipt {
  incomeId: string;
  period: Period;
  value: Cents;
  date: DateCivil;
}

export interface MonthIncome {
  value: Cents;
  date: DateCivil;
  source: 'confirmed' | 'floor' | 'received';
  divergence: Cents | null;
}

function activeInMonth(r: Income, comp: Period): boolean {
  if (comp < periodOf(r.start)) return false;
  if (r.end !== null && comp > periodOf(r.end)) return false;
  return r.type !== 'oneOff' || r.period === comp;
}

/** Expected value and source in the month, without receipt. Unconfirmed income never enters (variable only through the floor). */
function expected(r: Income): { value: Cents; source: 'confirmed' | 'floor' } | null {
  if (r.type === 'variable') return r.floor === null ? null : { value: r.floor, source: 'floor' };
  return r.value === null ? null : { value: r.value, source: 'confirmed' };
}

/**
 * Income of a period.
 * - fixed: the declared value, or the received one (with `divergence` = received − declared, null if equal);
 * - one-off: only in the recorded period;
 * - variable: the floor (0 changes nothing), or what was actually received.
 * Without `day`, the income assumes the last day of the month (conservative for cash).
 */
export function monthIncome(r: Income, comp: Period, receipts: readonly Receipt[]): MonthIncome | null {
  if (!activeInMonth(r, comp)) return null;
  const forecast = expected(r);
  if (forecast === null) return null;

  const received = receipts.find((x) => x.incomeId === r.id && x.period === comp);
  if (received) {
    const difference = received.value - forecast.value;
    return {
      value: received.value,
      date: received.date,
      source: 'received',
      divergence: difference === 0 ? null : cents(difference),
    };
  }
  const date = r.day === null ? lastDay(comp) : lastDayValid(comp, r.day);
  return { value: forecast.value, date, source: forecast.source, divergence: null };
}
