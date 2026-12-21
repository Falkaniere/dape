import { describe, expect, it } from 'vitest';
import { purgeFiles, runPurgeDaily } from '@/server/use-cases/documents/purge-files';

const now = new Date('2027-03-10T00:00:00Z');

function build(failureInStorage = false) {
  const erasedInStorage: string[] = [];
  const marked: string[] = [];
  return {
    erasedInStorage, marked,
    dep: {
      purge: {
        overdue: async () => [{ id: 'd1', path: 'u1/d1' }, { id: 'd2', path: 'u2/d2' }],
        markErased: async (ids: readonly string[]) => void marked.push(...ids),
        purgeRecords: async () => ({ messages: 3, proposals: 1 }),
      },
      storage: {
        erase: async (c: readonly string[]) => { if (failureInStorage) throw new Error('storage_500'); erasedInStorage.push(...c); },
        erasePrefix: async () => undefined,
      },
    },
  };
}

describe('purgeFiles', () => {
  it('deletes in Storage and only then sets erased_at', async () => {
    const m = build();
    expect(await purgeFiles(m.dep, now)).toEqual({ erased: 2 });
    expect(m.erasedInStorage).toEqual(['u1/d1', 'u2/d2']);
    expect(m.marked).toEqual(['d1', 'd2']);
  });

  it('a Storage failure marks nothing (tries again in the next round)', async () => {
    const m = build(true);
    await expect(purgeFiles(m.dep, now)).rejects.toThrow('storage_500');
    expect(m.marked).toEqual([]);
  });

  it('without expired items it does not touch Storage', async () => {
    const m = build();
    m.dep.purge.overdue = async () => [];
    expect(await purgeFiles(m.dep, now)).toEqual({ erased: 0 });
    expect(m.erasedInStorage).toEqual([]);
  });

  it('daily routine: expired files + table retention', async () => {
    const m = build();
    expect(await runPurgeDaily(m.dep, now)).toEqual({ erased: 2, records: { messages: 3, proposals: 1 } });
  });
});
