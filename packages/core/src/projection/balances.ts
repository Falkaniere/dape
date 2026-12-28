import { cents } from '../types/brands';
import type { Cents, CivilDate } from '../types/brands';
import { failure, ok } from '../types/result';
import type { Result } from '../types/result';
import type { Movement } from './effects';
import type { ReportedBalance, Snapshot } from './snapshot';

/** Latest anchor dated ≤ `until`; deterministic tie-break by the highest amount. */
function lastAnchor(anchors: readonly ReportedBalance[], until: CivilDate): ReportedBalance | null {
  let best: ReportedBalance | null = null;
  for (const a of anchors) {
    if (a.date > until) continue;
    if (best === null || a.date > best.date || (a.date === best.date && a.amount > best.amount)) best = a;
  }
  return best;
}

/** Date of the balance the user reported last for the account, up to `until`. */
export function anchorDate(s: Snapshot, accountId: string, until: CivilDate): CivilDate | null {
  return lastAnchor(s.reportedBalances.filter((a) => a.accountId === accountId), until)?.date ?? null;
}

/** Balance = latest anchor ≤ `until` + the account's movements after the anchor (date > anchor and ≤ until). */
export function accountBalance(
  s: Snapshot,
  accountId: string,
  until: CivilDate,
  movements: readonly Movement[],
): Result<Cents, 'without_anchor'> {
  const anchor = lastAnchor(
    s.reportedBalances.filter((a) => a.accountId === accountId),
    until,
  );
  if (anchor === null) return failure('without_anchor');
  let balance: number = anchor.amount;
  for (const m of movements) {
    if (m.accountId === accountId && m.date > anchor.date && m.date <= until) balance += m.amount;
  }
  return ok(cents(balance));
}

/** Debt balance = latest anchor ≤ `until` − debt payments after the anchor. Interest: see `project`. */
export function debtBalance(s: Snapshot, debtId: string, until: CivilDate): Result<Cents, 'without_anchor'> {
  const anchor = lastAnchor(
    s.reportedBalances.filter((a) => a.debtId === debtId),
    until,
  );
  if (anchor === null) return failure('without_anchor');
  let balance: number = anchor.amount;
  for (const l of s.transactions) {
    if (l.type === 'debt_payment' && l.debtId === debtId && l.date > anchor.date && l.date <= until) {
      balance -= l.totalAmount;
    }
  }
  return ok(cents(balance));
}
