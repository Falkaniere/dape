import type { Tx } from '../../ports/executor-transactional';
import type { InputRegistry } from '../../validation/registries';
import type { RegistryDependencies } from './dependencies';

export async function createCard(dep: RegistryDependencies, tx: Tx, e: Extract<InputRegistry, { type: 'cards' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.insert(tx, {
    type: 'cards', id, name: e.name, dayClosing: e.dayClosing, dayDueDate: e.dayDueDate, accountPaymentId: e.accountPaymentId,
  });
  return id;
}
