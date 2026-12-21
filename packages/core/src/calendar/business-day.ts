import { weekDay, addDays } from './dates';
import type { CivilDate } from '../types/brands';

/** Saturdays, Sundays and holidays move forward to the next business day (never back). */
export function adjustForBusinessDay(d: CivilDate, holidays: ReadonlySet<CivilDate>): CivilDate {
  let current = d;
  for (;;) {
    const dow = weekDay(current);
    if (dow !== 0 && dow !== 6 && !holidays.has(current)) return current;
    current = addDays(current, 1);
  }
}
