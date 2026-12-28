import { MONTH_NAMES } from './canonical-numbers';

const WORD = (pattern: string): RegExp => new RegExp(`(?<![\\p{L}\\d])(?:${pattern})(?![\\p{L}\\d])`, 'giu');
const NAMES = WORD(`(${MONTH_NAMES.join('|')})`);
const nameOf = (month: number): string => MONTH_NAMES[month - 1] as string;
const SHORT = MONTH_NAMES.map((m) => m.slice(0, 3));
/** "mar", "set", "out" and "dez" are also words: only a loose reading takes them for months. */
const CLEAR_SHORT = SHORT.filter((m) => !['mar', 'mai', 'set', 'out', 'dez'].includes(m));

const shortNames = (text: string, short: readonly string[]): string => text.replace(WORD(`(${short.join('|')})`), (m) => nameOf(SHORT.indexOf(m.toLowerCase()) + 1));

/** "02/2027" → "fevereiro de 2027", "jul" → "julho". Loose, for what the user typed: also "marco", "dez" and "mês 7". */
export function spellMonths(text: string, { loose }: { loose: boolean }): string {
  const spelled = text.replace(/(?<![\d/])(0?[1-9]|1[0-2])\/(\d{4})(?!\d)/g, (_all, month: string, year: string) => `${nameOf(Number(month))} de ${year}`);
  if (!loose) return shortNames(spelled, CLEAR_SHORT);
  return shortNames(spelled, SHORT).replace(WORD('marco'), 'março').replace(WORD('m[eê]s (0?[1-9]|1[0-2])'), (_all, month: string) => nameOf(Number(month)));
}

/** Months written by name, with or without the year, in order of appearance: "volta em julho" → ['julho']. */
export function monthsNamed(text: string): string[] {
  return [...text.matchAll(NAMES)].map((m) => (m[1] as string).toLowerCase());
}
