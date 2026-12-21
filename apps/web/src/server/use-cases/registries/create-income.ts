import type { Tx } from '../../ports/executor-transactional';
import type { InputRegistry } from '../../validation/registries';
import type { RegistryDependencies } from './dependencies';

export async function createIncome(dep: RegistryDependencies, tx: Tx, e: Extract<InputRegistry, { type: 'incomes' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.insert(tx, {
    type: 'incomes', id, income: e.income, description: e.description, value: e.value, floor: e.floor, day: e.day, period: e.period,
    start: e.start, end: e.end, accountId: e.accountId,
  });
  return id;
}
