import { cents } from '../types/brands';
import type { Cents, Ppm } from '../types/brands';
import { applyInterestMonth } from './apply-interest-month';

/** Above this the debt is already absurd and the next month could leave the safe range. */
const LIMIT_SAFE = 1_000_000_000_000_000;

export interface MonthDebt {
  month: number;
  balanceInitial: Cents;
  interest: Cents;
  payment: Cents;
  balanceFinal: Cents;
}

export interface EvolutionDebt {
  months: MonthDebt[];
  settlesInMonth: number | null;
  reason?: 'debt_grows' | 'debt_stable';
}

/**
 * Per month: first the interest on the opening balance, then the payment (limited to the balance with interest).
 * `settlesInMonth` is the 1st month with a final balance of 0; it never invents a date: if the 1st month's payment does not exceed the
 * interest, it is `null` with `debt_grows` (less) or `debt_stable` (equal). A balance <= 0 → `settlesInMonth: 0`.
 */
export function evolutionDebt(e: { balance: Cents; rate: Ppm; payment: Cents; months: number }): EvolutionDebt {
  if (e.balance <= 0) return { months: [], settlesInMonth: 0 };

  const months: MonthDebt[] = [];
  let balance = e.balance;
  const interestFirstMonth = applyInterestMonth(e.balance, e.rate).interest;

  for (let month = 1; month <= e.months; month++) {
    if (balance > LIMIT_SAFE) break; // exploding debt: stops before overflowing the safe integer
    const { balance: withInterest, interest } = applyInterestMonth(balance, e.rate);
    const payment = cents(Math.min(e.payment, withInterest));
    const balanceFinal = cents(withInterest - payment);
    months.push({ month, balanceInitial: balance, interest, payment, balanceFinal });
    if (balanceFinal === 0) return { months, settlesInMonth: month };
    balance = balanceFinal;
  }

  if (e.payment < interestFirstMonth) return { months, settlesInMonth: null, reason: 'debt_grows' };
  if (e.payment === interestFirstMonth) return { months, settlesInMonth: null, reason: 'debt_stable' };
  return { months, settlesInMonth: null };
}
