import { cents } from '../types/brands';
import type { Cents } from '../types/brands';

/**
 * Median of amounts per day, times `days`. Exact fractions (BigInt) all the way; half-up to cents only at the end.
 * With an even count, the two in the middle are averaged. Null without ratios.
 */
export function medianOfRatios(ratios: readonly { amount: Cents; days: number }[], days: number): Cents | null {
  if (ratios.length === 0) return null;
  const sorted = ratios.map((r) => ({ n: BigInt(r.amount), d: BigInt(r.days) })).sort((a, b) => {
    const difference = a.n * b.d - b.n * a.d;
    return difference < 0n ? -1 : difference > 0n ? 1 : 0;
  });
  const high = sorted[Math.floor(sorted.length / 2)]!;
  const low = sorted[Math.floor((sorted.length - 1) / 2)]!;
  const numerator = (low.n * high.d + high.n * low.d) * BigInt(days);
  const denominator = 2n * low.d * high.d;
  return cents(Number((2n * numerator + denominator) / (2n * denominator)));
}
