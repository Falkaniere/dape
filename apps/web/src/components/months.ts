import { monthInWords } from '@dape/core';
import type { ReferenceMonth } from '@dape/core';

const SHORT_MONTH_NAMES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** "2027-01" → "Jan" (short axis labels). */
export function shortMonth(c: ReferenceMonth): string {
  return SHORT_MONTH_NAMES[Number(c.slice(5, 7)) - 1] as string;
}

/** "2027-03" → "Março" (month name without the year). */
export function fullMonth(c: ReferenceMonth): string {
  const name = monthInWords(c).split(' de ')[0] as string;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** "fevereiro" or, in another year than the first month shown, "fevereiro de 2028" */
export function monthFrom(first: ReferenceMonth, month: ReferenceMonth): string {
  const name = fullMonth(month).toLowerCase();
  return month.slice(0, 4) === first.slice(0, 4) ? name : `${name} de ${month.slice(0, 4)}`;
}
