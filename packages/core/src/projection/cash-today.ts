import { add } from '../types/brands';
import type { Cents, CivilDate } from '../types/brands';
import { accountBalance } from './balances';
import { recordedMovements } from './effects';
import type { Snapshot } from './snapshot';

/** Balance of an account today: the last reported one and what was recorded since. Null while none was reported. */
export function accountToday(s: Snapshot, accountId: string, today: CivilDate): Cents | null {
  const balance = accountBalance(s, accountId, today, recordedMovements(s));
  return balance.ok ? balance.value : null;
}

/** Balance of the cash accounts today. Null without a cash account, or while one of them has no reported balance. */
export function cashToday(s: Snapshot, today: CivilDate): Cents | null {
  const balances = s.accounts.filter((a) => a.inCash).map((a) => accountToday(s, a.id, today));
  const known = balances.filter((b) => b !== null);
  return balances.length === 0 || known.length < balances.length ? null : add(...known);
}
