import type { PrivilegedStorage } from '../../ports/storage';
import type { PurgeRepository } from '../../ports/purge-repository';

export interface PurgeDependencies {
  purge: PurgeRepository;
  storage: PrivilegedStorage;
}

/** Deletes the file from the bucket and only then fills `deleted_at`. A Storage failure leaves everything for the next round. */
export async function purgeFiles(dep: PurgeDependencies, now: Date): Promise<{ deleted: number }> {
  const expired = await dep.purge.expired(now);
  if (expired.length === 0) return { deleted: 0 };
  await dep.storage.deleteValue(expired.map((d) => d.path));
  await dep.purge.markDeleted(expired.map((d) => d.id), now);
  return { deleted: expired.length };
}

/** Daily routine: expired files (Storage + `deleted_at`) and table retention. */
export async function runDailyPurge(dep: PurgeDependencies, now: Date): Promise<{ deleted: number; records: Record<string, number> }> {
  const { deleted } = await purgeFiles(dep, now);
  return { deleted, records: await dep.purge.purgeRecords() };
}
