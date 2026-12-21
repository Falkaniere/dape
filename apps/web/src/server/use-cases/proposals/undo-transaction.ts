import type { Tx } from '../../ports/db-transaction-executor';
import type { TransactionsRepository, ResultUndo } from '../../ports/transactions-repository';
import type { Clock } from '../../ports/clock';

/** Fills `undone_at`; nothing is deleted. Idempotent: undoing again returns `already_undone` (no new event). */
export async function undoTransaction(
  dep: { transactions: TransactionsRepository; clock: Clock },
  tx: Tx,
  id: string,
): Promise<ResultUndo> {
  return dep.transactions.undo(tx, id, dep.clock.now());
}
