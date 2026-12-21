import { describe, expect, it } from 'vitest';
import { purgeFiles, runDailyPurge } from '@/server/use-cases/documents/purge-files';

const now = new Date('2027-03-10T00:00:00Z');

function build(storageFailure = false) {
  const deletedInStorage: string[] = [];
  const checked: string[] = [];
  return {
    deletedInStorage, checked,
    dep: {
      purge: {
        expired: async () => [{ id: 'd1', path: 'u1/d1' }, { id: 'd2', path: 'u2/d2' }],
        markDeleted: async (ids: readonly string[]) => void checked.push(...ids),
        purgeRecords: async () => ({ messages: 3, proposals: 1 }),
      },
      storage: {
        deleteValue: async (c: readonly string[]) => { if (storageFailure) throw new Error('storage_500'); deletedInStorage.push(...c); },
        deletePrefix: async () => undefined,
      },
    },
  };
}

describe('purgeFiles', () => {
  it('deletes in Storage and only then marks deleted_at', async () => {
    const m = build();
    expect(await purgeFiles(m.dep, now)).toEqual({ deleted: 2 });
    expect(m.deletedInStorage).toEqual(['u1/d1', 'u2/d2']);
    expect(m.checked).toEqual(['d1', 'd2']);
  });

  it('a Storage failure marks nothing (retries in the next round)', async () => {
    const m = build(true);
    await expect(purgeFiles(m.dep, now)).rejects.toThrow('storage_500');
    expect(m.checked).toEqual([]);
  });

  it('with nothing expired it does not touch Storage', async () => {
    const m = build();
    m.dep.purge.expired = async () => [];
    expect(await purgeFiles(m.dep, now)).toEqual({ deleted: 0 });
    expect(m.deletedInStorage).toEqual([]);
  });

  it('daily routine: expired files + table retention', async () => {
    const m = build();
    expect(await runDailyPurge(m.dep, now)).toEqual({ deleted: 2, records: { messages: 3, proposals: 1 } });
  });
});
