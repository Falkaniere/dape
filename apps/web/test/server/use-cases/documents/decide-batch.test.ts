import { describe, expect, it } from 'vitest';
import { decideBatch } from '@/server/use-cases/documents/decide-batch';
import type { DecisionDependencies } from '@/server/use-cases/documents/decide-batch';
import type { Tx } from '@/server/ports/db-transaction-executor';
import type { BatchProposal } from '@/server/ports/batches-repository';

const CLAIMS = { sub: 'u1', role: 'authenticated' as const };
const BATCH: BatchProposal[] = [
  { id: 'p-ok', status: 'pending', missingFields: [], hasDuplicateSuspicion: false, data: null },
  { id: 'p-dup', status: 'pending', missingFields: [], hasDuplicateSuspicion: true, data: null },
  { id: 'p-falta', status: 'pending', missingFields: ['amount_text'], hasDuplicateSuspicion: false, data: null },
  { id: 'p-antiga', status: 'confirmed', missingFields: [], hasDuplicateSuspicion: false, data: null },
];

function build(batch: BatchProposal[] | null = BATCH) {
  const confirmed: { id: string; anyway: boolean }[] = [];
  const discarded: string[][] = [];
  const decided: { when: Date; deleteAt: Date }[] = [];
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: Tx) => Promise<unknown>) => fn({} as Tx) },
    batches: {
      create: async () => undefined,
      batchProposals: async () => batch,
      discard: async (_tx: Tx, ids: readonly string[]) => void discarded.push([...ids]),
      decide: async (_tx: Tx, _id: string, when: Date, deleteAt: Date) => void decided.push({ when, deleteAt }),
    },
    // the real confirmation is tested separately; here we only observe what the batch asks to confirm
    confirmation: {
      proposals: {
        lock: async (_tx: Tx, id: string) => ({ id, status: 'pending', data: {}, missingFields: id === 'p-falta' ? ['amount_text'] : [], transactionId: null }),
      },
    },
    clock: { now: () => new Date('2027-03-01T12:00:00Z') },
  } as unknown as DecisionDependencies;
  return { dep, confirmed, discarded, decided };
}

describe('decideBatch', () => {
  it('nonexistent batch (or another user\'s) → not_found, touching nothing', async () => {
    const m = build(null);
    expect(await decideBatch(m.dep, CLAIMS, 'x', { mode: 'all' })).toEqual({ type: 'not_found' });
    expect(m.decided).toEqual([]);
  });

  it('discard: nothing new is confirmed, all pending discarded, and the file scheduled for 24 h', async () => {
    const m = build();
    const r = await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'discard' });
    expect(r).toEqual({ type: 'decided', confirmed: 1, discarded: 3, notConfirmed: [] });
    expect(m.discarded).toEqual([['p-ok', 'p-dup', 'p-falta']]);
    expect(m.decided[0]?.deleteAt.toISOString()).toBe('2027-03-02T12:00:00.000Z');
  });

  it('"all" tries to confirm only the complete ones without a duplicate (the duplicate and the incomplete are left out and discarded)', async () => {
    const m = build();
    const r = await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'all' });
    // `p-ok` reaches the confirmation (which fails here for lack of a snapshot in the fake) and the other two are discarded
    expect(r.type).toBe('decided');
    if (r.type !== 'decided') return;
    expect(r.notConfirmed).toHaveLength(1);
    expect(m.discarded).toEqual([['p-dup', 'p-falta']]);
  });

  it('"selected" confirms exactly the chosen ones, including a duplicate checked on purpose', async () => {
    const m = build();
    const r = await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'selected', ids: ['p-dup'] });
    if (r.type !== 'decided') throw new Error('esperava decidido');
    expect(r.notConfirmed).toHaveLength(1);
    expect(m.discarded).toEqual([['p-ok', 'p-falta']]);
  });

  it('repeating a decision whose answer was lost tells what was recorded, instead of zero', async () => {
    const m = build([{ ...BATCH[0]!, status: 'confirmed' }, { ...BATCH[1]!, status: 'discarded' }]);
    expect(await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'selected', ids: ['p-ok'] })).toEqual({ type: 'decided', confirmed: 1, discarded: 1, notConfirmed: [] });
  });

  it('"selected" stops, deciding nothing, when a line without a warning was recorded elsewhere during the review', async () => {
    const data = { type: 'expense', totalAmount: 5000, amount: 5000, date: '2027-01-04', description: 'Mercado', paymentMethodId: 'acc', paymentMethodType: 'account', installments: 1, documentInstallment: null, source: 'pdf' };
    const m = build(BATCH.map((p) => ({ ...p, data })));
    const updates: { id: string; duplicateOf: string | null }[] = [];
    Object.assign(m.dep.batches, { updateProposal: async (_t: Tx, id: string, _d: unknown, _m: unknown, duplicateOf: string | null) => void updates.push({ id, duplicateOf }) });
    const manual = { id: 't1', accountId: 'acc', cardId: null, totalAmount: 5000, date: '2027-01-04', description: 'Mercado', source: 'manual', externalId: null };
    Object.assign(m.dep.confirmation, { snapshot: { load: async () => ({ snapshot: { transactions: [manual], installments: [] }, dataVersion: 1 }) } });
    const r = await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'selected', ids: ['p-ok', 'p-dup'] });
    expect(r).toMatchObject({
      type: 'new_duplicates',
      items: [{ proposalId: 'p-ok', checkedByDefault: false, duplicateSuspicions: [expect.any(String)] }, { proposalId: 'p-dup' }, { proposalId: 'p-falta' }],
    });
    expect(updates).toEqual([{ id: 'p-ok', duplicateOf: 't1' }]);
    // A stored suspicion the screen did not show stops it too; one it showed does not.
    const unseen = await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'selected', ids: ['p-dup'], acknowledgedDuplicates: [] });
    expect(unseen).toMatchObject({ type: 'new_duplicates' });
    expect(m.discarded).toEqual([]);
    expect(m.decided).toEqual([]);
  });
});
