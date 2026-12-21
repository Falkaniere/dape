import { addDays } from './dates';
import { dateCivil } from '../types/brands';
import type { DateCivil } from '../types/brands';

/**
 * Holidays of the national banking calendar (computed). State and municipal holidays are left out.
 * List: 01/01, Carnival (Monday and Tuesday), Good Friday, 21/04, 01/05, Corpus Christi,
 * 07/09, 12/10, 02/11, 15/11, 20/11 e 25/12.
 */

function two(n: number): string {
  return String(n).padStart(2, '0');
}

/** Meeus/Jones/Butcher algorithm (Gregorian calendar). */
export function easter(year: number): DateCivil {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return dateCivil(`${String(year).padStart(4, '0')}-${two(month)}-${two(day)}`);
}

export function holidaysBankingNational(year: number): ReadonlySet<DateCivil> {
  const fixed = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
  const p = easter(year);
  const furniture = [-48, -47, -2, 60].map((days) => addDays(p, days));
  return new Set<DateCivil>([...fixed.map((md) => dateCivil(`${String(year).padStart(4, '0')}-${md}`)), ...furniture]);
}
