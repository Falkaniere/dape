import type { Tx } from '../../ports/db-transaction-executor';
import type { TransactionsRepository, ResultUndo } from '../../ports/transactions-repository';
import type { Clock } from '../../ports/clock';

/**
 * Fills `undone_at`; nothing is deleted. Idempotent: undoing again returns `already_undone` (no new event).
 * Undoing a statement payment also forgets that the user said the statement was settled by it.
 */
export async function undoTransaction(
  dep: { transactions: TransactionsRepository; clock: Clock },
  tx: Tx,
  id: string,
): Promise<ResultUndo> {
  const result = await dep.transactions.undo(tx, id, dep.clock.now());
  if (result === 'undone') await dep.transactions.forgetReportedTotalOf(tx, id);
  return result;
}
