import type { Tx } from '../../ports/db-transaction-executor';
import type { RegistryInput } from '../../validation/registry';
import type { RegistryDependencies } from './dependencies';

/** Creates the debt and, if the balance was reported, its balance anchor (balance = last anchor + payments). */
export async function createDebt(dep: RegistryDependencies, tx: Tx, e: Extract<RegistryInput, { type: 'debts' }>): Promise<string> {
  const id = dep.ids();
  await dep.repo.insert(tx, {
    type: 'debts', id, debt: e.debt, creditor: e.creditor, rate: e.rate, plannedPayment: e.plannedPayment,
    dueDay: e.dueDay, priority: e.priority,
  });
  if (e.balance !== null) {
    await dep.repo.insert(tx, { type: 'balances', id: dep.ids(), accountId: null, debtId: id, date: dep.clock.today(), amount: e.balance });
  }
  return id;
}
