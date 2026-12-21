import type { Tx } from '../../ports/db-transaction-executor';
import type { RegistryInput } from '../../validation/registry';
import type { RegistryDependencies } from './dependencies';

export async function createAccount(dep: RegistryDependencies, tx: Tx, e: Extract<RegistryInput, { type: 'accounts' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.insert(tx, { type: 'accounts', id, name: e.name, account: e.account, inCash: e.inCash, inPosition: e.inPosition });
  return id;
}
