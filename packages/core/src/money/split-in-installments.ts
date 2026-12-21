import { cents } from '../types/brands';
import type { Cents } from '../types/brands';

/**
 * Splits `total` into `n` integer installments. The integer remainder goes on the 1st installment
 * (10000 / 3 → [3334, 3333, 3333]). The sum is exact and every installment is > 0.
 */
export function splitInInstallments(total: Cents, n: number): Cents[] {
  if (!Number.isInteger(n) || n < 1) throw new Error(`Invalid number of installments: ${String(n)}`);
  if (total < n) throw new Error('The total does not cover 1 cent per installment');
  const base = Math.floor(total / n);
  const rest = total - base * n;
  return Array.from({ length: n }, (_, i) => cents(i === 0 ? base + rest : base));
}
