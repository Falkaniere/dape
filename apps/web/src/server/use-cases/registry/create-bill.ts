import type { Tx } from '../../ports/db-transaction-executor';
import type { RegistryInput } from '../../validation/registry';
import type { RegistryDependencies } from './dependencies';

export async function createBill(dep: RegistryDependencies, tx: Tx, e: Extract<RegistryInput, { type: 'bills' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.insert(tx, {
    type: 'bills', id, description: e.description, amount: e.amount, recurrence: e.recurrence, dueDay: e.dueDay,
    dueMonth: e.dueMonth, start: e.start, end: e.end,
  });
  return id;
}
