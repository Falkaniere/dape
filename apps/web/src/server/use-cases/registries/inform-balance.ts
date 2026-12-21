import type { Tx } from '../../ports/executor-transactional';
import type { InputRegistry } from '../../validation/registries';
import type { RegistryDependencies } from './dependencies';

/** Provided balance = new anchor on today's date (an old anchor is never edited). */
export async function informBalance(dep: RegistryDependencies, tx: Tx, e: Extract<InputRegistry, { type: 'balances' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.insert(tx, { type: 'balances', id, accountId: e.accountId, debtId: e.debtId, date: dep.clock.today(), value: e.value });
  return id;
}
