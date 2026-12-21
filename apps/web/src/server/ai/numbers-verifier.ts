import { sameNumber, canonicalNumbers } from '@dape/core';
import type { CivilDate, CanonicalNumber } from '@dape/core';

export interface NumbersSources {
  toolResults: readonly string[];
  userMessages: readonly string[];
  accountNames: readonly string[];
}

export type VerificationResult = { ok: true } | { ok: false; numberWithoutSource: CanonicalNumber };

/**
 * "AI reads and explains; code calculates": every number in the AI text must exist in the sources (tool result,
 * what the user wrote, account names) or be today's date. Tolerant version: compares canonical values,
 * not the spelling ("4.500" ≡ "R$ 4.500,00").
 */
export function verifyNumbers(aiText: string, sources: NumbersSources, today: CivilDate): VerificationResult {
  const allowed: CanonicalNumber[] = [
    { type: 'date', date: today },
    ...[...sources.toolResults, ...sources.userMessages, ...sources.accountNames].flatMap((t) => canonicalNumbers(t, today)),
  ];
  for (const number of canonicalNumbers(aiText, today)) {
    if (!allowed.some((p) => sameNumber(number, p))) return { ok: false, numberWithoutSource: number };
  }
  return { ok: true };
}
