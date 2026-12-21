import { failure, ok } from '../types/result';
import type { Result } from '../types/result';

const UPFRONT_PURCHASE = /^(?:[àa] vista)$/;
const QUANTITY = /^(?:em\s+)?(\d+)\s*(?:x|vezes|parcelas?)?$/;
const MAX = 120;

/** Reads "10x", "10 vezes", "em 10", "à vista". Limit 1..120. */
export function parseInstallmentsText(text: string): Result<number, 'invalid'> {
  const t = text.trim().toLowerCase();
  if (UPFRONT_PURCHASE.test(t)) return ok(1);
  const m = QUANTITY.exec(t);
  const n = Number(m?.[1]);
  if (!m || n < 1 || n > MAX) return failure('invalid');
  return ok(n);
}
