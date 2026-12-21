import { cents } from '../types/brands';
import type { Cents, DateCivil } from '../types/brands';
import { failure, ok } from '../types/result';
import type { Result } from '../types/result';
import type { Movement } from './effects';
import type { BalanceProvided, Snapshot } from './snapshot';

/** Latest anchor with a date ≤ `until`; deterministic tie-break by the greater value. */
function lastAnchor(anchors: readonly BalanceProvided[], until: DateCivil): BalanceProvided | null {
  let best: BalanceProvided | null = null;
  for (const a of anchors) {
    if (a.date > until) continue;
    if (best === null || a.date > best.date || (a.date === best.date && a.value > best.value)) best = a;
  }
  return best;
}

/** Balance = latest anchor ≤ `until` + the account's movements after the anchor (date > anchor and ≤ until). */
export function accountBalance(
  s: Snapshot,
  accountId: string,
  until: DateCivil,
  movements: readonly Movement[],
): Result<Cents, 'without_anchor'> {
  const anchor = lastAnchor(
    s.balancesProvided.filter((a) => a.accountId === accountId),
    until,
  );
  if (anchor === null) return failure('without_anchor');
  let balance: number = anchor.value;
  for (const m of movements) {
    if (m.accountId === accountId && m.date > anchor.date && m.date <= until) balance += m.value;
  }
  return ok(cents(balance));
}

/** Debt balance = latest anchor ≤ `until` − debt payments after the anchor. Interest: see `project`. */
export function debtBalance(s: Snapshot, debtId: string, until: DateCivil): Result<Cents, 'without_anchor'> {
  const anchor = lastAnchor(
    s.balancesProvided.filter((a) => a.debtId === debtId),
    until,
  );
  if (anchor === null) return failure('without_anchor');
  let balance: number = anchor.value;
  for (const l of s.entries) {
    if (l.type === 'payment_debt' && l.debtId === debtId && l.date > anchor.date && l.date <= until) {
      balance -= l.valueTotal;
    }
  }
  return ok(cents(balance));
}
