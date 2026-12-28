import { MONTH_NAMES, addMonths, canonicalNumbers, monthsNamed, referenceMonthOf, sameNumber, spellMonths } from '@dape/core';
import type { CivilDate, CanonicalNumber } from '@dape/core';

export interface NumbersSources {
  toolResults: readonly string[];
  userMessages: readonly string[];
  accountNames: readonly string[];
}

export type VerificationResult = { ok: true } | { ok: false; numberWithoutSource: CanonicalNumber } | { ok: false; monthWithoutSource: string };

const DAY_OF_MONTH = new RegExp(`(?<!\\d)(\\d{1,2})º? de (${MONTH_NAMES.join('|')})(?: de (\\d{4}))?`, 'giu');
const numberOfMonth = (name: string): string => String(MONTH_NAMES.indexOf(name.toLowerCase() as (typeof MONTH_NAMES)[number]) + 1).padStart(2, '0');
const nameOfMonth = (iso: string): string => MONTH_NAMES[Number(iso.slice(5, 7)) - 1] as string;

/** "5 de fevereiro" → "02-05". */
const dayAndMonth = (day: string, month: string): string => `${numberOfMonth(month)}-${day.padStart(2, '0')}`;

/**
 * "AI reads and explains; code calculates": every number in the AI text must exist in the sources (tool result,
 * what the user wrote, account names) or be today's date. Tolerant version: compares canonical values,
 * not the spelling ("4.500" ≡ "R$ 4.500,00", "25/01" ≡ "25 de janeiro"). A month by name ("volta em julho") needs a source too;
 * the current one and its neighbours do not, because people call them "mês passado" and "mês que vem".
 */
export function verifyNumbers(aiText: string, sources: NumbersSources, today: CivilDate): VerificationResult {
  const known = [...sources.toolResults, ...sources.accountNames, ...sources.userMessages].map((t) => spellMonths(t, { loose: true }));
  const allowed: CanonicalNumber[] = [{ type: 'date', date: today }, ...known.flatMap((t) => canonicalNumbers(t, today))];
  const dates = allowed.flatMap((n) => (n.type === 'date' ? [n.date] : []));
  const month = referenceMonthOf(today);
  const nearby = [-1, 0, 1].map((k) => addMonths(month, k));

  // The screens leave the current year out: a day and month, or a month, without a year in the source is in one of these.
  const days = new Set([...dates.map((d) => d.slice(5)), ...known.flatMap((t) => [...t.matchAll(DAY_OF_MONTH)].map((m) => dayAndMonth(m[1] as string, m[2] as string)))]);
  const years = new Set(nearby.map((m) => m.slice(0, 4)));
  const months = new Set([
    ...nearby.map(nameOfMonth), ...dates.map(nameOfMonth), ...allowed.flatMap((n) => (n.type === 'referenceMonth' ? [nameOfMonth(n.c)] : [])), ...known.flatMap(monthsNamed),
  ]);
  const hasSource = (n: CanonicalNumber): boolean =>
    allowed.some((p) => sameNumber(n, p)) || (n.type === 'date' && days.has(n.date.slice(5)))
    || (n.type === 'referenceMonth' && (nearby.includes(n.c) || (n.c.slice(0, 4) === month.slice(0, 4) && months.has(nameOfMonth(n.c)))));

  const text = spellMonths(aiText, { loose: false }).replace(DAY_OF_MONTH, (all: string, day: string, name: string, year: string | undefined) =>
    (days.has(dayAndMonth(day, name)) && (year === undefined || years.has(year) || allowed.some((n) => n.type === 'referenceMonth' && n.c.startsWith(year))) ? '' : all));
  const numberWithoutSource = canonicalNumbers(text, today).find((n) => !hasSource(n));
  if (numberWithoutSource !== undefined) return { ok: false, numberWithoutSource };
  const monthWithoutSource = monthsNamed(text).find((m) => !months.has(m));
  return monthWithoutSource === undefined ? { ok: true } : { ok: false, monthWithoutSource };
}
