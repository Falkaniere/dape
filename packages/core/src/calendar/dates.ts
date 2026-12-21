import { referenceMonth, civilDate } from '../types/brands';
import type { ReferenceMonth, CivilDate } from '../types/brands';

/** Civil calendar arithmetic, without `Date` (H. Hinnant's days_from_civil / civil_from_days algorithms). */

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}

function parts(d: CivilDate): { year: number; month: number; day: number } {
  return { year: Number(d.slice(0, 4)), month: Number(d.slice(5, 7)), day: Number(d.slice(8, 10)) };
}

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Dias desde 1970-01-01. */
export function toEpochDays(d: CivilDate): number {
  const { year, month, day } = parts(d);
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (month + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function fromEpochDays(n: number): CivilDate {
  const z = n + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  const year = yoe + era * 400 + (month <= 2 ? 1 : 0);
  return civilDate(`${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`);
}

export function addDays(d: CivilDate, n: number): CivilDate {
  return fromEpochDays(toEpochDays(d) + n);
}

export function compareDates(a: CivilDate, b: CivilDate): -1 | 0 | 1 {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** 0 = domingo. 1970-01-01 foi quinta (4). */
export function weekDay(d: CivilDate): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  const r = (((toEpochDays(d) + 4) % 7) + 7) % 7;
  return r as 0 | 1 | 2 | 3 | 4 | 5 | 6;
}

export function referenceMonthOf(d: CivilDate): ReferenceMonth {
  return referenceMonth(d.slice(0, 7));
}

export function addMonths(c: ReferenceMonth, n: number): ReferenceMonth {
  const index = Number(c.slice(0, 4)) * 12 + (Number(c.slice(5, 7)) - 1) + n;
  const year = Math.floor(index / 12);
  const month = index - year * 12 + 1;
  return referenceMonth(`${pad(year, 4)}-${pad(month, 2)}`);
}

export function daysInMonth(c: ReferenceMonth): number {
  const year = Number(c.slice(0, 4));
  const month = Number(c.slice(5, 7));
  if (month === 2) return isLeap(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function firstDay(c: ReferenceMonth): CivilDate {
  return civilDate(`${c}-01`);
}

export function lastDay(c: ReferenceMonth): CivilDate {
  return civilDate(`${c}-${pad(daysInMonth(c), 2)}`);
}

/** Day 1..31, capped at the end of the month (30 in February becomes 28/29). */
export function lastValidDay(c: ReferenceMonth, day: number): CivilDate {
  if (!Number.isInteger(day) || day < 1 || day > 31) throw new Error(`Invalid day: ${String(day)}`);
  return civilDate(`${c}-${pad(Math.min(day, daysInMonth(c)), 2)}`);
}

/** Days left in the month of `today`, counting today. */
export function remainingDaysInMonth(today: CivilDate): number {
  return daysInMonth(referenceMonthOf(today)) - parts(today).day + 1;
}
