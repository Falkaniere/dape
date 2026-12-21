import type { Tx } from '../../ports/executor-transactional';
import type { InputRegistry } from '../../validation/registries';
import type { RegistryDependencies } from './dependencies';

export async function createCommitment(dep: RegistryDependencies, tx: Tx, e: Extract<InputRegistry, { type: 'commitments' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.insert(tx, {
    type: 'commitments', id, description: e.description, value: e.value, recurrence: e.recurrence, dayDueDate: e.dayDueDate,
    monthDueDate: e.monthDueDate, start: e.start, end: e.end,
  });
  return id;
}
