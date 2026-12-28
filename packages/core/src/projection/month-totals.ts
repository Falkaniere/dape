import { cents } from '../types/brands';
import type { Cents } from '../types/brands';
import type { Step } from './project';

export interface MonthTotals {
  inflows: Cents;
  outflows: Cents;
  leftover: Cents;
}

/**
 * The whole month in three numbers, where `inflows − outflows = leftover`. It includes what the reported balance
 * already had of the month, so in the current month it differs from `Step.surplus`. Debt payments stay out of
 * `outflows`: the leftover is what goes to the debts or is kept.
 */
export function monthTotals(step: Step): MonthTotals {
  const inflows = step.inflows + step.settledInflows;
  const outflows = step.bills + step.paidStatements + step.otherOutflows + step.totalDailySpending + step.settledOutflows;
  return { inflows: cents(inflows), outflows: cents(outflows), leftover: cents(inflows - outflows) };
}
