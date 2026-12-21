import type { Tx } from '../../ports/db-transaction-executor';
import type { RegistryInput } from '../../validation/registry';
import { NotFound } from './dependencies';
import type { RegistryDependencies } from './dependencies';

/** No delete: archive. A nonexistent id and another user's id give the same `NotFound`. */
export async function archive(dep: RegistryDependencies, tx: Tx, e: Extract<RegistryInput, { type: 'archive' }>): Promise<string> {
  const found = await dep.repo.archive(tx, e.target, e.id, { now: dep.clock.now(), today: dep.clock.today() });
  if (!found) throw new NotFound();
  return e.id;
}
