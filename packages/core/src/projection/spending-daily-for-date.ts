import { cents } from '../types/brands';
import type { Cents, Period, DateCivil } from '../types/brands';
import { failure, ok } from '../types/result';
import type { Result } from '../types/result';
import { project } from './project';
import type { ParametersProjection } from './project';
import type { Snapshot } from './snapshot';

const CEILING_DEFAULT = 100_000; // R$ 1,000 per day

/**
 * Greatest daily spending `g` in [0, ceiling] such that the exit month is ≤ `target`.
 * Binary search, valid because spending less never delays the exit (P1). `ok(null)` if not even g = 0 reaches it.
 */
export function spendingDailyForDate(
  s: Snapshot,
  today: DateCivil,
  target: Period,
  p: Omit<ParametersProjection, 'spendingDaily'>,
  ceiling: Cents = cents(CEILING_DEFAULT),
): Result<Cents | null, 'incomplete'> {
  let incomplete = false;
  const leavesUntil = (g: number): boolean => {
    const r = project(s, today, { ...p, spendingDaily: cents(g) });
    if (r.type === 'incomplete') {
      incomplete = true;
      return false;
    }
    return r.exitMonth !== null && r.exitMonth <= target;
  };

  if (!leavesUntil(0)) return incomplete ? failure('incomplete') : ok(null);
  if (leavesUntil(ceiling)) return ok(ceiling);

  let good = 0;
  let bad: number = ceiling;
  while (bad - good > 1) {
    const method = Math.floor((good + bad) / 2);
    if (leavesUntil(method)) good = method;
    else bad = method;
  }
  return ok(cents(good));
}
