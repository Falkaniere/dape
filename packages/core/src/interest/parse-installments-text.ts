import { failure, ok } from '../types/result';
import type { Result } from '../types/result';

const A_VIEW = /^(?:[àa] vista)$/;
const Quantity = /^(?:em\s+)?(\d+)\s*(?:x|vezes|parcelas?)?$/;
const Max = 120;

/** Reads "10x", "10 vezes", "em 10", "à vista". Limit 1..120. */
export function parseInstallmentsText(text: string): Result<number, 'invalid'> {
  const t = text.trim().toLowerCase();
  if (A_VIEW.test(t)) return ok(1);
  const m = Quantity.exec(t);
  const n = Number(m?.[1]);
  if (!m || n < 1 || n > Max) return failure('invalid');
  return ok(n);
}
