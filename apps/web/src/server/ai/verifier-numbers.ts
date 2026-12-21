import { sameNumber, numbersCanonical } from '@dape/core';
import type { DateCivil, NumberCanonical } from '@dape/core';

export interface NumbersSources {
  toolResults: readonly string[];
  messagesUser: readonly string[];
  namesAccounts: readonly string[];
}

export type VerificationResult = { ok: true } | { ok: false; numberWithoutSource: NumberCanonical };

/**
 * "AI reads and explains; code calculates": every number in the AI text must exist in the sources (tool result,
 * what the user wrote, account names) or be today's date. Tolerant version: compares canonical values,
 * not the spelling ("4.500" ≡ "R$ 4.500,00").
 */
export function verifyNumbers(textIA: string, sources: NumbersSources, today: DateCivil): VerificationResult {
  const allowed: NumberCanonical[] = [
    { type: 'date', date: today },
    ...[...sources.toolResults, ...sources.messagesUser, ...sources.namesAccounts].flatMap((t) => numbersCanonical(t, today)),
  ];
  for (const number of numbersCanonical(textIA, today)) {
    if (!allowed.some((p) => sameNumber(number, p))) return { ok: false, numberWithoutSource: number };
  }
  return { ok: true };
}
