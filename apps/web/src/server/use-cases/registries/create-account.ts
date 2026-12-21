import type { Tx } from '../../ports/executor-transactional';
import type { InputRegistry } from '../../validation/registries';
import type { RegistryDependencies } from './dependencies';

export async function createAccount(dep: RegistryDependencies, tx: Tx, e: Extract<InputRegistry, { type: 'accounts' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.insert(tx, { type: 'accounts', id, name: e.name, account: e.account, entersInCash: e.entersInCash, entersInPosition: e.entersInPosition });
  return id;
}
