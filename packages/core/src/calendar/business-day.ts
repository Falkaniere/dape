import { weekDay, addDays } from './dates';
import type { DateCivil } from '../types/brands';

/** Saturday, Sunday and holidays move forward to the next business day (never back). */
export function adjustForBusinessDay(d: DateCivil, holidays: ReadonlySet<DateCivil>): DateCivil {
  let current = d;
  for (;;) {
    const dow = weekDay(current);
    if (dow !== 0 && dow !== 6 && !holidays.has(current)) return current;
    current = addDays(current, 1);
  }
}
