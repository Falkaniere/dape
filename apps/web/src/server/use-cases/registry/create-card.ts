import type { Tx } from '../../ports/db-transaction-executor';
import type { RegistryInput } from '../../validation/registry';
import type { RegistryDependencies } from './dependencies';

export async function createCard(dep: RegistryDependencies, tx: Tx, e: Extract<RegistryInput, { type: 'cards' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.insert(tx, {
    type: 'cards', id, name: e.name, closingDay: e.closingDay, dueDay: e.dueDay, paymentAccountId: e.paymentAccountId,
  });
  return id;
}
