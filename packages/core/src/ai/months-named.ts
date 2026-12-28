import { MONTH_NAMES } from './canonical-numbers';

const NAMES = new RegExp(`(?<![\\p{L}\\d])(${MONTH_NAMES.join('|').replace('março', 'mar[cç]o')})(?![\\p{L}\\d])`, 'giu');

/** Months written by name, with or without the year, in order of appearance: "volta em julho" → ['julho']. */
export function monthsNamed(text: string): string[] {
  return [...text.matchAll(NAMES)].map((m) => (m[1] as string).toLowerCase().replace('marco', 'março'));
}
