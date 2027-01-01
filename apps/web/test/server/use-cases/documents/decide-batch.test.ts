import { describe, expect, it } from 'vitest';
import type { ReferenceMonth } from '@dape/core';
import { decideBatch } from '@/server/use-cases/documents/decide-batch';
import type { DecisionDependencies } from '@/server/use-cases/documents/decide-batch';
import type { Tx } from '@/server/ports/db-transaction-executor';
import type { NewDiscrepancy } from '@/server/ports/discrepancies-repository';
import type { BatchDetails, BatchProposal } from '@/server/ports/batches-repository';

const CLAIMS = { sub: 'u1', role: 'authenticated' as const };
const DATA = { type: 'expense', totalAmount: 5000, amount: 5000, date: '2027-01-04', description: 'Mercado', paymentMethodId: 'acc', paymentMethodType: 'account', installments: 1, documentInstallment: null, source: 'pdf', statementMonth: null };
const BATCH: BatchProposal[] = [
  { id: 'p-ok', status: 'pending', missingFields: [], hasDuplicateSuspicion: false, data: DATA },
  { id: 'p-dup', status: 'pending', missingFields: [], hasDuplicateSuspicion: true, data: { ...DATA, description: 'Posto' } },
  { id: 'p-falta', status: 'pending', missingFields: ['amount_text'], hasDuplicateSuspicion: false, data: { ...DATA, amount: null, totalAmount: null } },
  { id: 'p-antiga', status: 'confirmed', missingFields: [], hasDuplicateSuspicion: false, data: DATA },
];

function build(batch: BatchProposal[] | null = BATCH, details: Partial<BatchDetails> = {}) {
  const kept: NewDiscrepancy[] = [];
  const confirmed: { id: string; anyway: boolean }[] = [];
  const discarded: string[][] = [];
  const decided: { when: Date; deleteAt: Date }[] = [];
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: Tx) => Promise<unknown>) => fn({} as Tx) },
    batches: {
      create: async () => undefined,
      batchProposals: async () => batch,
      details: async () => ({ source: 'pdf', documentTotal: null, carried: 0, warnings: [], ...details }),
      discard: async (_tx: Tx, ids: readonly string[]) => void discarded.push([...ids]),
      decide: async (_tx: Tx, _id: string, when: Date, deleteAt: Date) => void decided.push({ when, deleteAt }),
    },
    // the real confirmation is tested separately; here we only observe what the batch asks to confirm
    confirmation: {
      ids: () => 'd1',
      snapshot: { load: async () => ({ dataVersion: 1, snapshot: { transactions: [], installments: [], bills: [], incomes: [] } }) },
      proposals: {
        lock: async (_tx: Tx, id: string) => ({ id, status: 'pending', data: {}, missingFields: id === 'p-falta' ? ['amount_text'] : [], transactionId: null }),
      },
    },
    discrepancies: { insert: async (_tx: Tx, d: NewDiscrepancy) => void kept.push(d) },
    clock: { now: () => new Date('2027-03-01T12:00:00Z') },
  } as unknown as DecisionDependencies;
  return { dep, confirmed, discarded, decided, kept };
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
    expect(r).toEqual({ type: 'decided', confirmed: 1, discarded: 3, notConfirmed: [], discrepancy: null });
    expect(m.discarded).toEqual([['p-ok', 'p-dup', 'p-falta']]);
    expect(m.decided[0]?.deleteAt.toISOString()).toBe('2027-03-02T12:00:00.000Z');
  });

  it('"all" tries to confirm only the complete ones without a duplicate (the duplicate and the incomplete are left out and discarded)', async () => {
    const m = build();
    const r = await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'all' });
    // `p-ok` reaches the confirmation (which fails here for lack of data in the fake proposal) and the other two are discarded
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
    expect(await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'selected', ids: ['p-ok'] })).toEqual({ type: 'decided', confirmed: 1, discarded: 1, notConfirmed: [], discrepancy: null });
  });

  it('"selected" stops, deciding nothing, when a line without a warning was recorded elsewhere during the review', async () => {
    const data = { type: 'expense', totalAmount: 5000, amount: 5000, date: '2027-01-04', description: 'Mercado', paymentMethodId: 'acc', paymentMethodType: 'account', installments: 1, documentInstallment: null, source: 'pdf' };
    const m = build(BATCH.map((p) => ({ ...p, data })));
    const updates: { id: string; duplicateOf: string | null }[] = [];
    Object.assign(m.dep.batches, { updateProposal: async (_t: Tx, id: string, _d: unknown, _m: unknown, duplicateOf: string | null) => void updates.push({ id, duplicateOf }) });
    const manual = { id: 't1', accountId: 'acc', cardId: null, totalAmount: 5000, date: '2027-01-04', description: 'Mercado', source: 'manual', externalId: null };
    Object.assign(m.dep.confirmation, { snapshot: { load: async () => ({ snapshot: { transactions: [manual], installments: [], bills: [], incomes: [] }, dataVersion: 1 }) } });
    const r = await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'selected', ids: ['p-ok', 'p-dup'] });
    expect(r).toMatchObject({
      type: 'new_duplicates',
      items: [{ proposalId: 'p-ok', checkedByDefault: false, duplicate: { type: 'recorded' } }, { proposalId: 'p-dup' }, { proposalId: 'p-falta' }],
    });
    expect(updates).toEqual([{ id: 'p-ok', duplicateOf: 't1' }]);
    // A stored suspicion the screen did not show stops it too; one it showed does not.
    const unseen = await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'selected', ids: ['p-dup'], acknowledgedDuplicates: [] });
    expect(unseen).toMatchObject({ type: 'new_duplicates' });
    expect(m.discarded).toEqual([]);
    expect(m.decided).toEqual([]);
  });

  describe('difference from the document total', () => {
    const onCard = { ...DATA, paymentMethodId: 'card', paymentMethodType: 'card', statementMonth: '2027-01' };
    const line = (id: string, status: BatchProposal['status'], amount: number, hasDuplicateSuspicion = false): BatchProposal =>
      ({ id, status, missingFields: [], hasDuplicateSuspicion, data: { ...onCard, amount, totalAmount: amount } });

    it('is measured with what was recorded and kept as pending, with its card and month', async () => {
      const m = build([line('a', 'confirmed', 433820), line('b', 'discarded', 1000)], { documentTotal: 438520 as never });
      expect(await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'selected', ids: ['a'] })).toMatchObject({ confirmed: 1, discrepancy: 4700 });
      expect(m.kept).toEqual([{ id: 'd1', batchId: 'l1', cardId: 'card', referenceMonth: '2027-01', amount: 4700 }]);
    });

    it('a line left out because the app already had it is not a difference', async () => {
      const m = build([line('a', 'confirmed', 4000), line('b', 'discarded', 1000, true)], { documentTotal: 5000 as never });
      expect(await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'selected', ids: ['a'] })).toMatchObject({ discrepancy: null });
      expect(m.kept).toEqual([]);
    });

    it('nothing is kept when nothing was recorded', async () => {
      const m = build([line('a', 'pending', 4000)], { documentTotal: 5000 as never });
      expect(await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'discard' })).toMatchObject({ confirmed: 0, discrepancy: null });
      expect(m.kept).toEqual([]);
    });
  });
});

describe('decideBatch: lines that may be something registered', () => {
  const bill = 'c0000000-0000-4000-8000-000000000001';
  const january = '2027-01' as ReferenceMonth;
  const complete = { ...DATA, destinationId: null, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, kind: 'transaction', transactionProposalId: null };
  function withRent() {
    const lines: BatchProposal[] = [{ id: 'p1', status: 'pending', missingFields: [], hasDuplicateSuspicion: false, data: complete }];
    const m = build(lines);
    const inserted: { billId: string | null }[] = [];
    const bills = [{ id: bill, description: 'Aluguel', amount: 5000, recurrence: 'monthly', dueDay: 7, dueMonth: null, start: '2026-01-01', end: null }];
    Object.assign(m.dep.confirmation, {
      snapshot: { load: async () => ({ dataVersion: 1, snapshot: { accounts: [], cards: [], reportedBalances: [], statements: [], transactions: [], installments: [], bills, incomes: [], receivables: [], debts: [] } }) },
      proposals: { lock: async (_tx: Tx, id: string) => ({ id, status: 'pending', data: complete, missingFields: [], transactionId: null }), markConfirmed: async () => undefined, siblingReceivables: async () => [] },
      transactions: { insert: async (_tx: Tx, l: { billId: string | null }) => void inserted.push(l) },
    });
    return { ...m, inserted };
  }
  const selected = { mode: 'selected' as const, ids: ['p1'], acknowledgedDuplicates: [] };

  it('without the answer nothing is decided, and the lines go back with the question', async () => {
    const m = withRent();
    expect(await decideBatch(m.dep, CLAIMS, 'l1', { ...selected, registryAnswers: new Map() })).toMatchObject({ type: 'registry_questions', items: [{ proposalId: 'p1', registered: { id: bill } }] });
    expect([m.decided, m.inserted]).toEqual([[], []]);
  });
  it('records it as the bill, or apart, as answered', async () => {
    const as = withRent();
    expect(await decideBatch(as.dep, CLAIMS, 'l1', { ...selected, registryAnswers: new Map([['p1', { id: bill, referenceMonth: january }]]) })).toMatchObject({ type: 'decided', confirmed: 1, notConfirmed: [] });
    expect(as.inserted).toMatchObject([{ billId: bill }]);
    const apart = withRent();
    await decideBatch(apart.dep, CLAIMS, 'l1', { ...selected, registryAnswers: new Map([['p1', 'apart' as const]]) });
    expect(apart.inserted).toMatchObject([{ billId: null }]);
  });
  it('the question comes back on the line that was chosen, not on a twin left out', async () => {
    const m = withRent();
    const twin = await m.dep.batches.batchProposals({} as Tx, 'l1');
    Object.assign(m.dep.batches, { batchProposals: async () => ['p0', 'p1'].map((id) => ({ ...twin![0]!, id })) });
    const r = await decideBatch(m.dep, CLAIMS, 'l1', { ...selected, registryAnswers: new Map() });
    expect(r).toMatchObject({ type: 'registry_questions', items: [{ proposalId: 'p0', registered: null }, { proposalId: 'p1', registered: { id: bill } }] });
  });
  it('a chosen line said to be of someone else is confirmed with their name', async () => {
    const m = withRent();
    const names: string[] = [];
    Object.assign(m.dep.confirmation.transactions, { findOrCreateCounterpart: async (_tx: Tx, nickname: string) => (names.push(nickname), 'c1'), insertReceivable: async () => undefined });
    expect(await decideBatch(m.dep, CLAIMS, 'l1', { ...selected, thirdParties: new Map([['p1', 'Bia']]) })).toMatchObject({ confirmed: 1 });
    expect(names).toEqual(['Bia']);
  });
  it('the category the user chose replaces the suggested one', async () => {
    const m = withRent();
    await decideBatch(m.dep, CLAIMS, 'l1', { ...selected, categories: new Map([['p1', 'moradia']]) });
    expect(m.inserted).toMatchObject([{ category: 'moradia' }]);
  });
  it('a page opened before the question existed records apart, as it did', async () => {
    const m = withRent();
    expect(await decideBatch(m.dep, CLAIMS, 'l1', selected)).toMatchObject({ type: 'decided', confirmed: 1 });
    expect(m.inserted).toMatchObject([{ billId: null }]);
  });
  it('"all" leaves out what still has a question', async () => {
    const m = withRent();
    expect(await decideBatch(m.dep, CLAIMS, 'l1', { mode: 'all' })).toMatchObject({ type: 'decided', confirmed: 0, discarded: 1 });
  });
});
