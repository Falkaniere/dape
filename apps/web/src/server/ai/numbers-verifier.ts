import { MONTH_NAMES, canonicalNumbers, monthsNamed, sameNumber } from '@dape/core';
import type { CivilDate, CanonicalNumber } from '@dape/core';

export interface NumbersSources {
  toolResults: readonly string[];
  userMessages: readonly string[];
  accountNames: readonly string[];
}

export type VerificationResult = { ok: true } | { ok: false; numberWithoutSource: CanonicalNumber } | { ok: false; monthWithoutSource: string };

/**
 * "AI reads and explains; code calculates": every number in the AI text must exist in the sources (tool result,
 * what the user wrote, account names) or be today's date. Tolerant version: compares canonical values,
 * not the spelling ("4.500" ≡ "R$ 4.500,00"). A month by name ("volta em julho") needs a source too.
 */
export function verifyNumbers(aiText: string, sources: NumbersSources, today: CivilDate): VerificationResult {
  const allowed: CanonicalNumber[] = [
    { type: 'date', date: today },
    ...[...sources.toolResults, ...sources.userMessages, ...sources.accountNames].flatMap((t) => canonicalNumbers(t, today)),
  ];
  for (const number of canonicalNumbers(aiText, today)) {
    if (!allowed.some((p) => sameNumber(number, p))) return { ok: false, numberWithoutSource: number };
  }
  const todayMonth = MONTH_NAMES[Number(today.slice(5, 7)) - 1] as string;
  const months = new Set([todayMonth, ...[...sources.toolResults, ...sources.userMessages, ...sources.accountNames].flatMap(monthsNamed)]);
  const monthWithoutSource = monthsNamed(aiText).find((m) => !months.has(m) && !isDateFrom(allowed, m));
  return monthWithoutSource === undefined ? { ok: true } : { ok: false, monthWithoutSource };
}

/** "12/03" or "03/2027" in a source is also March. */
function isDateFrom(allowed: readonly CanonicalNumber[], month: string): boolean {
  const number = String(MONTH_NAMES.indexOf(month as (typeof MONTH_NAMES)[number]) + 1).padStart(2, '0');
  return allowed.some((n) => (n.type === 'date' ? n.date : n.type === 'referenceMonth' ? n.c : '').slice(5, 7) === number);
}
