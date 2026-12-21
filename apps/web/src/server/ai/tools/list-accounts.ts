import type { Tx } from '../../ports/executor-transactional';
import type { SnapshotReader } from '../../ports/repository-snapshot';
import { inputError, schemaListAccounts, resultOk } from './definitions';
import type { ResultTool } from './definitions';

/** Registry data only. Balances and movement amounts never leave here. */
export async function listAccounts(dep: { snapshot: SnapshotReader }, tx: Tx, inputRaw: unknown): Promise<ResultTool> {
  const input = schemaListAccounts.safeParse(inputRaw);
  if (!input.success) return inputError('list_accounts');
  const { snapshot: s } = await dep.snapshot.load(tx);
  const wants = (t: string): boolean => input.data.type === 'all' || input.data.type === t;
  return resultOk({
    ...(wants('accounts') && { accounts: s.accounts.map((c) => ({ id: c.id, name: c.name, type: c.type })) }),
    ...(wants('cards') && {
      cards: s.cards.map((c) => ({ id: c.id, name: c.name, day_closing: c.dayClosing, day_due_date: c.dayDueDate })),
    }),
    ...(wants('commitments') && {
      commitments: s.commitments.map((c) => ({ id: c.id, description: c.description, recurrence: c.recurrence, day_due_date: c.dayDueDate })),
    }),
    ...(wants('debts') && { debts: s.debts.filter((d) => d.settledAt === null).map((d) => ({ id: d.id, description: d.description })) }),
    ...(wants('incomes') && { incomes: s.incomes.map((r) => ({ id: r.id, type: r.type, day: r.day })) }),
  });
}
