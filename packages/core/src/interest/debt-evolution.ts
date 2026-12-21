import { cents } from '../types/brands';
import type { Cents, Ppm } from '../types/brands';
import { applyMonthInterest } from './apply-month-interest';

/** Above this the debt is already absurd and the next month could leave the safe range. */
const SAFE_LIMIT = 1_000_000_000_000_000;

export interface DebtMonth {
  month: number;
  initialBalance: Cents;
  interest: Cents;
  payment: Cents;
  finalBalance: Cents;
}

export interface DebtEvolution {
  months: DebtMonth[];
  settlesInMonth: number | null;
  reason?: 'grows_debt' | 'debt_stable';
}

/**
 * Per month: first the interest on the opening balance, then the payment (capped at the balance with interest).
 * `paidOffInMonth` is the 1st month with a final balance of 0; it never invents a date: if the 1st month's payment does not exceed
 * the interest, it is `null` with `grows_debt` (less) or `debt_stable` (equal). Balance <= 0 → `paidOffInMonth: 0`.
 */
export function debtEvolution(e: { balance: Cents; rate: Ppm; payment: Cents; months: number }): DebtEvolution {
  if (e.balance <= 0) return { months: [], settlesInMonth: 0 };

  const months: DebtMonth[] = [];
  let balance = e.balance;
  const firstMonthInterest = applyMonthInterest(e.balance, e.rate).interest;

  for (let month = 1; month <= e.months; month++) {
    if (balance > SAFE_LIMIT) break; // exploding debt: stops before overflowing the safe integer
    const { balance: withInterest, interest } = applyMonthInterest(balance, e.rate);
    const payment = cents(Math.min(e.payment, withInterest));
    const finalBalance = cents(withInterest - payment);
    months.push({ month, initialBalance: balance, interest, payment, finalBalance });
    if (finalBalance === 0) return { months, settlesInMonth: month };
    balance = finalBalance;
  }

  if (e.payment < firstMonthInterest) return { months, settlesInMonth: null, reason: 'grows_debt' };
  if (e.payment === firstMonthInterest) return { months, settlesInMonth: null, reason: 'debt_stable' };
  return { months, settlesInMonth: null };
}
