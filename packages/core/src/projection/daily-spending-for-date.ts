import { cents } from '../types/brands';
import type { Cents, ReferenceMonth, CivilDate } from '../types/brands';
import { failure, ok } from '../types/result';
import type { Result } from '../types/result';
import { project } from './project';
import type { ProjectionParameters } from './project';
import type { Snapshot } from './snapshot';

const DEFAULT_CEILING = 100_000; // R$ 1.000 per day

/**
 * Highest daily spending `g` in [0, ceiling] such that the exit month is ≤ `target`.
 * Binary search, valid because spending less never delays the exit (P1). `ok(null)` if not even g = 0 reaches it.
 */
export function dailySpendingForDate(
  s: Snapshot,
  today: CivilDate,
  target: ReferenceMonth,
  p: Omit<ProjectionParameters, 'dailySpending'>,
  ceiling: Cents = cents(DEFAULT_CEILING),
): Result<Cents | null, 'incomplete'> {
  let incompleta = false;
  const exitsBy = (g: number): boolean => {
    const r = project(s, today, { ...p, dailySpending: cents(g) });
    if (r.type === 'incomplete') {
      incompleta = true;
      return false;
    }
    return r.exitMonth !== null && r.exitMonth <= target;
  };

  if (!exitsBy(0)) return incompleta ? failure('incomplete') : ok(null);
  if (exitsBy(ceiling)) return ok(ceiling);

  let good = 0;
  let bad: number = ceiling;
  while (bad - good > 1) {
    const paymentMethod = Math.floor((good + bad) / 2);
    if (exitsBy(paymentMethod)) good = paymentMethod;
    else bad = paymentMethod;
  }
  return ok(cents(good));
}
