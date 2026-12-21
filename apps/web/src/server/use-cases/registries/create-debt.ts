import type { Tx } from '../../ports/executor-transactional';
import type { InputRegistry } from '../../validation/registries';
import type { RegistryDependencies } from './dependencies';

/** Creates the debt and, if the balance was provided, its balance anchor (balance = last anchor + payments). */
export async function createDebt(dep: RegistryDependencies, tx: Tx, e: Extract<InputRegistry, { type: 'debts' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.insert(tx, {
    type: 'debts', id, debt: e.debt, creditor: e.creditor, rate: e.rate, paymentPlanned: e.paymentPlanned,
    dayDueDate: e.dayDueDate, priority: e.priority,
  });
  if (e.balance !== null) {
    await dep.repo.insert(tx, { type: 'balances', id: dep.ids(), accountId: null, debtId: id, date: dep.clock.today(), value: e.balance });
  }
  return id;
}
