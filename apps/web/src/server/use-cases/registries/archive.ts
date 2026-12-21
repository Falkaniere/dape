import type { Tx } from '../../ports/executor-transactional';
import type { InputRegistry } from '../../validation/registries';
import { NotFound } from './dependencies';
import type { RegistryDependencies } from './dependencies';

/** No delete: archive. A nonexistent id and another user's id give the same `NotFound`. */
export async function archive(dep: RegistryDependencies, tx: Tx, e: Extract<InputRegistry, { type: 'archive' }>): Promise<string> {
  const found = await dep.repo.archive(tx, e.target, e.id, dep.clock.now());
  if (!found) throw new NotFound();
  return e.id;
}
