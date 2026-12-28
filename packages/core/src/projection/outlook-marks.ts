import type { OutlookStep } from './balance-outlook';

type BalanceStep = Pick<OutlookStep, 'referenceMonth' | 'endBalance'>;

export interface OutlookMarks {
  /** First month that ends below zero. */
  runsOut: BalanceStep | null;
  /** Most negative month (the first one, on a tie). */
  lowest: BalanceStep | null;
  /** First month after the lowest one that ends at zero or more; null if none in the period. */
  recovers: BalanceStep | null;
}

/** The three moments the user has to see. All null when the balance never goes below zero. */
export function outlookMarks(steps: readonly BalanceStep[]): OutlookMarks {
  const mark = (step: BalanceStep | undefined): BalanceStep | null =>
    step ? { referenceMonth: step.referenceMonth, endBalance: step.endBalance } : null;
  const runsOut = steps.find((s) => s.endBalance < 0);
  if (!runsOut) return { runsOut: null, lowest: null, recovers: null };
  const lowest = steps.reduce((a, b) => (b.endBalance < a.endBalance ? b : a), runsOut);
  const recovers = steps.find((s) => s.referenceMonth > lowest.referenceMonth && s.endBalance >= 0);
  return { runsOut: mark(runsOut), lowest: mark(lowest), recovers: mark(recovers) };
}
