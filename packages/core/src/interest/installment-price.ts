import { cents } from '../types/brands';
import type { Cents, Ppm } from '../types/brands';

const MILLION = 1_000_000n;

/**
 * Price-table installment, as an exact rational with a single half-up rounding:
 *   PMT = P·ppm·(10⁶+ppm)ⁿ / (10⁶·((10⁶+ppm)ⁿ − 10⁶ⁿ))
 * Extra guarantee: the installment is never less than ⌈P / n⌉, so the total paid never falls below
 * the principal when interest is negligible against the rounding.
 * A rate of 0 throws: use `splitInInstallments`.
 */
export function installmentPrice(main: Cents, rate: Ppm, n: number): Cents {
  if (!Number.isInteger(n) || n < 1) throw new Error(`Invalid number of installments: ${String(n)}`);
  if (rate === 0) throw new Error('Taxa 0: use dividirEmParcelas');
  if (main <= 0) throw new Error('Principal deve ser > 0');

  const base = MILLION + BigInt(rate);
  const power = base ** BigInt(n);
  const numerator = BigInt(main) * BigInt(rate) * power;
  const denominator = MILLION * (power - MILLION ** BigInt(n));
  const pmt = (2n * numerator + denominator) / (2n * denominator);
  const floor = (BigInt(main) + BigInt(n) - 1n) / BigInt(n);
  return cents(Number(pmt > floor ? pmt : floor));
}
