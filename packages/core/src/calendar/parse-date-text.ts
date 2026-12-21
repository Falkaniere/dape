import { referenceMonth, civilDate } from '../types/brands';
import type { ReferenceMonth, CivilDate } from '../types/brands';
import { failure, ok } from '../types/result';
import type { Result } from '../types/result';
import { referenceMonthOf, compareDates, daysInMonth, addDays, addMonths } from './dates';

type Preference = 'past' | 'future';
type DateError = 'invalid' | 'ambiguous';

const RELATIVE_DAY_WORDS: Readonly<Record<string, number>> = { 'hoje': 0, 'ontem': -1, 'anteontem': -2, 'amanha': 1, 'amanhã': 1 };
const DAY_MONTH = /^(\d{1,2})\/(\d{1,2})$/;
const DAY_MONTH_YEAR = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/;
const DAY_N = /^dia\s+(\d{1,2})$/;
const SEARCH_YEARS = 8; // covers the gap between leap years (29/02)
const SEARCH_MONTHS = 12;

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

/** Returns the date if (year, month, day) exists in the calendar; otherwise null. */
function build(year: number, month: number, day: number): CivilDate | null {
  if (month < 1 || month > 12 || day < 1) return null;
  const comp = referenceMonth(`${pad(year, 4)}-${pad(month, 2)}`);
  if (day > daysInMonth(comp)) return null;
  return civilDate(`${comp}-${pad(day, 2)}`);
}

function serves(d: CivilDate, today: CivilDate, preference: Preference): boolean {
  const c = compareDates(d, today);
  return preference === 'past' ? c <= 0 : c >= 0;
}

/** dd/mm without a year: the nearest occurrence in the preference direction, counting today. */
function withoutYear(day: number, month: number, today: CivilDate, preference: Preference): CivilDate | null {
  const todayYear = Number(today.slice(0, 4));
  const step = preference === 'past' ? -1 : 1;
  for (let i = 0; i <= SEARCH_YEARS; i++) {
    const d = build(todayYear + i * step, month, day);
    if (d !== null && serves(d, today, preference)) return d;
  }
  return null;
}

/** "dia d": the current month or its neighbors in the preference direction, skipping months without that day. */
function monthDay(day: number, today: CivilDate, preference: Preference): CivilDate | null {
  const step = preference === 'past' ? -1 : 1;
  const base: ReferenceMonth = referenceMonthOf(today);
  for (let i = 0; i <= SEARCH_MONTHS; i++) {
    const c = addMonths(base, i * step);
    const d = build(Number(c.slice(0, 4)), Number(c.slice(5, 7)), day);
    if (d !== null && serves(d, today, preference)) return d;
  }
  return null;
}

function resolveImport(d: CivilDate | null): Result<CivilDate, DateError> {
  return d === null ? failure('invalid') : ok(d);
}

export function parseDateText(text: string, today: CivilDate, preference: Preference): Result<CivilDate, DateError> {
  const t = text.trim().toLowerCase();
  if (t === '') return failure('invalid');

  const shift = RELATIVE_DAY_WORDS[t];
  if (shift !== undefined) return ok(addDays(today, shift));

  const withYear = DAY_MONTH_YEAR.exec(t);
  if (withYear) {
    const year = withYear[3] as string;
    return resolveImport(build(year.length === 2 ? 2000 + Number(year) : Number(year), Number(withYear[2]), Number(withYear[1])));
  }

  const dayMonth = DAY_MONTH.exec(t);
  if (dayMonth) return resolveImport(withoutYear(Number(dayMonth[1]), Number(dayMonth[2]), today, preference));

  const dayN = DAY_N.exec(t);
  if (dayN) return resolveImport(monthDay(Number(dayN[1]), today, preference));

  if (/^\d+$/.test(t)) return failure('ambiguous');
  return failure('invalid');
}
