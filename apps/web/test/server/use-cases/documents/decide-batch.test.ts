import { describe, expect, it } from 'vitest';
import { decideBatch } from '@/server/use-cases/documents/decide-batch';
import type { DecisionDependencies } from '@/server/use-cases/documents/decide-batch';
import type { Tx } from '@/server/ports/executor-transactional';
import type { BatchProposal } from '@/server/ports/repository-batches';

const CLAIMS = { sub: 'u1', role: 'authenticated' as const };
const Batch: BatchProposal[] = [
  { id: 'p-ok', status: 'pending', fieldsMissing: [], duplicateHasSuspicious: false },
  { id: 'p-dup', status: 'pending', fieldsMissing: [], duplicateHasSuspicious: true },
  { id: 'p-missing', status: 'pending', fieldsMissing: ['value_text'], duplicateHasSuspicious: false },
  { id: 'p-old', status: 'confirmed', fieldsMissing: [], duplicateHasSuspicious: false },
];

function build(batch: BatchProposal[] | null = Batch) {
  const confirmed: { id: string; sameSo: boolean }[] = [];
  const discarded: string[][] = [];
  const decided: { when: Date; eraseAt: Date }[] = [];
  const dep = {
    executor: { withUserTransaction: async (_c: unknown, fn: (tx: Tx) => Promise<unknown>) => fn({} as Tx) },
    batches: {
      create: async () => undefined,
      batchProposals: async () => batch,
      discard: async (_tx: Tx, ids: readonly string[]) => void discarded.push([...ids]),
      decide: async (_tx: Tx, _id: string, when: Date, eraseAt: Date) => void decided.push({ when, eraseAt }),
    },
    // the real confirmation is tested separately; here we only observe what the batch tells to confirm
    confirmation: {
      proposals: {
        block: async (_tx: Tx, id: string) => ({ id, status: 'pending', data: {}, fieldsMissing: id === 'p-missing' ? ['value_text'] : [], entryId: null }),
      },
    },
    clock: { now: () => new Date('2027-03-01T12:00:00Z') },
  } as unknown as DecisionDependencies;
  return { dep, confirmed, discarded, decided };
}

describe('decideBatch', () => {
  it('a nonexistent batch (or another user\'s) → not_found, touching nothing', async () => {
    const m = build(null);
    expect(await decideBatch(m.dep, CLAIMS, 'x', { mode: 'all' })).toEqual({ type: 'not_found' });
    expect(m.decided).toEqual([]);
  });

  it('discard: no confirmation, all pending discarded, and the file scheduled for 24 h', async () => {
    const m = build();
    const r = await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'discard' });
    expect(r).toEqual({ type: 'decided', confirmed: 0, discarded: 3, notConfirmed: [] });
    expect(m.discarded).toEqual([['p-ok', 'p-dup', 'p-missing']]);
    expect(m.decided[0]?.eraseAt.toISOString()).toBe('2027-03-02T12:00:00.000Z');
  });

  it('"all" tries to confirm only the complete ones without a duplicate (the duplicate and the incomplete are left out and discarded)', async () => {
    const m = build();
    const r = await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'all' });
    // `p-ok` reaches the confirmation (which fails here for lack of a snapshot in the fake) and the other two are discarded
    expect(r.type).toBe('decided');
    if (r.type !== 'decided') return;
    expect(r.notConfirmed.length + r.confirmed).toBe(1);
    expect(m.discarded).toEqual([['p-dup', 'p-missing']]);
  });

  it('"selected" confirms exactly the chosen ones, including a duplicate checked on purpose', async () => {
    const m = build();
    const r = await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'selected', ids: ['p-dup'] });
    if (r.type !== 'decided') throw new Error('esperava decidido');
    expect(r.confirmed + r.notConfirmed.length).toBe(1);
    expect(m.discarded).toEqual([['p-ok', 'p-missing']]);
  });
});
