import { billTerms, referenceMonthOf } from '@dape/core';
import type { Clock } from '../../ports/clock';
import type { Tx } from '../../ports/db-transaction-executor';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import { inputError, listAccountsSchema, resultOk } from './definitions';
import type { ToolResult } from './definitions';

/** Registry data only. Balances and movement amounts never leave here. */
export async function listAccounts(dep: { snapshot: ReaderSnapshot; clock: Pick<Clock, 'today'> }, tx: Tx, rawInput: unknown): Promise<ToolResult> {
  const input = listAccountsSchema.safeParse(rawInput);
  if (!input.success) return inputError('list_accounts');
  const { snapshot: s } = await dep.snapshot.load(tx);
  const month = referenceMonthOf(dep.clock.today());
  const wants = (t: string): boolean => input.data.type === 'all' || input.data.type === t;
  return resultOk({
    ...(wants('accounts') && { accounts: s.accounts.map((c) => ({ id: c.id, name: c.name, type: c.type })) }),
    ...(wants('cards') && {
      cards: s.cards.map((c) => ({ id: c.id, name: c.name, closing_day: c.closingDay, due_day: c.dueDay })),
    }),
    ...(wants('bills') && {
      bills: s.bills.map((c) => ({ id: c.id, description: c.description, recurrence: c.recurrence, due_day: billTerms(c, month).dueDay })),
    }),
    ...(wants('debts') && { debts: s.debts.filter((d) => d.paidOffAt === null).map((d) => ({ id: d.id, description: d.description })) }),
    ...(wants('incomes') && { incomes: s.incomes.map((r) => ({ id: r.id, type: r.type, day: r.day })) }),
  });
}
