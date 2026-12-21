import type { Tx } from '../../ports/db-transaction-executor';
import type { RegistryInput } from '../../validation/registry';
import type { RegistryDependencies } from './dependencies';

/** Reported balance = new anchor on today's date (an old anchor is never edited). */
export async function reportBalance(dep: RegistryDependencies, tx: Tx, e: Extract<RegistryInput, { type: 'balances' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.insert(tx, { type: 'balances', id, accountId: e.accountId, debtId: e.debtId, date: dep.clock.today(), amount: e.amount });
  return id;
}
