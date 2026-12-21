import type { StoragePrivileged } from '../../ports/storage';
import type { RepositoryPurge } from '../../ports/repository-purge';

export interface PurgeDependencies {
  purge: RepositoryPurge;
  storage: StoragePrivileged;
}

/** Deletes the file from the bucket and only then fills `erased_at`. A Storage failure leaves everything for the next round. */
export async function purgeFiles(dep: PurgeDependencies, now: Date): Promise<{ erased: number }> {
  const overdue = await dep.purge.overdue(now);
  if (overdue.length === 0) return { erased: 0 };
  await dep.storage.erase(overdue.map((d) => d.path));
  await dep.purge.markErased(overdue.map((d) => d.id), now);
  return { erased: overdue.length };
}

/** Daily routine: expired files (Storage + `erased_at`) and table retention. */
export async function runPurgeDaily(dep: PurgeDependencies, now: Date): Promise<{ erased: number; records: Record<string, number> }> {
  const { erased } = await purgeFiles(dep, now);
  return { erased, records: await dep.purge.purgeRecords() };
}
