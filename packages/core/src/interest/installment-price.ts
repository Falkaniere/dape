import { cents } from '../types/brands';
import type { Cents, Ppm } from '../types/brands';

const Million = 1_000_000n;

/**
 * Price-table installment, as an exact rational with a single half-up rounding:
 *   PMT = P·ppm·(10⁶+ppm)ⁿ / (10⁶·((10⁶+ppm)ⁿ − 10⁶ⁿ))
 * Additional guarantee: the installment is never less than ⌈P / n⌉, so the total paid never falls below
 * the principal when the interest is negligible next to the rounding.
 * A rate of 0 throws: use `splitInInstallments`.
 */
export function installmentPrice(main: Cents, rate: Ppm, n: number): Cents {
  if (!Number.isInteger(n) || n < 1) throw new Error(`Invalid number of installments: ${String(n)}`);
  if (rate === 0) throw new Error('Taxa 0: use dividirEmParcelas');
  if (main <= 0) throw new Error('Principal deve ser > 0');

  const base = Million + BigInt(rate);
  const power = base ** BigInt(n);
  const numerator = BigInt(main) * BigInt(rate) * power;
  const denominator = Million * (power - Million ** BigInt(n));
  const pmt = (2n * numerator + denominator) / (2n * denominator);
  const floor = (BigInt(main) + BigInt(n) - 1n) / BigInt(n);
  return cents(Number(pmt > floor ? pmt : floor));
}
