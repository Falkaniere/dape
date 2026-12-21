import { cents } from '../types/brands';
import type { Cents, Ppm } from '../types/brands';

const MILLION = 1_000_000n;

/**
 * The project's single rounding rule: half-up to cents (BigInt, no floating point).
 * interest = half_up(balance × ppm / 10⁶). A balance <= 0 earns no interest.
 */
export function applyMonthInterest(balance: Cents, rate: Ppm): { balance: Cents; interest: Cents } {
  if (balance <= 0 || rate === 0) return { balance, interest: cents(0) };
  const interest = (BigInt(balance) * BigInt(rate) + MILLION / 2n) / MILLION;
  return { balance: cents(balance + Number(interest)), interest: cents(Number(interest)) };
}
