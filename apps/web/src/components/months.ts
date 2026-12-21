import { monthBySpelledOut } from '@dape/core';
import type { Period } from '@dape/core';

const MONTHS_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** "2027-01" → "Jan" (short axis labels). */
export function monthShort(c: Period): string {
  return MONTHS_SHORT[Number(c.slice(5, 7)) - 1] as string;
}

/** "2027-03" → "Março" (month name without the year). */
export function monthFull(c: Period): string {
  const name = monthBySpelledOut(c).split(' de ')[0] as string;
  return name.charAt(0).toUpperCase() + name.slice(1);
}
