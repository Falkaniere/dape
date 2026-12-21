import type { Tx } from '../../ports/db-transaction-executor';
import type { RegistryInput } from '../../validation/registry';
import type { RegistryDependencies } from './dependencies';

export async function createIncome(dep: RegistryDependencies, tx: Tx, e: Extract<RegistryInput, { type: 'incomes' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.insert(tx, {
    type: 'incomes', id, income: e.income, description: e.description, amount: e.amount, floor: e.floor, day: e.day, referenceMonth: e.referenceMonth,
    start: e.start, end: e.end, accountId: e.accountId,
  });
  return id;
}
