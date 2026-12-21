import type { Tx } from '../../ports/executor-transactional';
import type { RepositoryEntries, ResultUndo } from '../../ports/repository-entries';
import type { Clock } from '../../ports/clock';

/** Fills `undone_at`; nothing is deleted. Idempotent: undoing again returns `already_undone` (no new event). */
export async function undoEntry(
  dep: { entries: RepositoryEntries; clock: Clock },
  tx: Tx,
  id: string,
): Promise<ResultUndo> {
  return dep.entries.undo(tx, id, dep.clock.now());
}
