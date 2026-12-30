import { describe, expect, it } from 'vitest';
import { cents, civilDate } from '@dape/core';
import type { ReferenceMonth, Snapshot, TransactionSnapshot } from '@dape/core';
import { confirmProposal } from '@/server/use-cases/proposals/confirm-proposal';
import type { ConfirmationDependencies } from '@/server/use-cases/proposals/confirm-proposal';
import type { NewStatement, NewInstallment, NewTransaction } from '@/server/ports/transactions-repository';
import type { LockedProposal } from '@/server/ports/proposals-repository';
import type { Tx } from '@/server/ports/db-transaction-executor';

const TX = {} as Tx;
const ACCOUNT = 'c0000000-0000-4000-8000-000000000001';
const CARD = 'c0000000-0000-4000-8000-000000000002';

const baseData = {
  type: 'expense', amount: 8490, totalAmount: 8490, description: 'Mercado', date: '2027-01-05', paymentMethodId: ACCOUNT, paymentMethodType: 'account', destinationId: null,
  installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, source: 'chat',
  kind: 'transaction', transactionProposalId: null, documentInstallment: null, statementMonth: null,
};

const received: TransactionSnapshot = {
  id: 'r1', type: 'income', amount: cents(1), totalAmount: cents(1), date: civilDate('2027-01-05'), accountId: ACCOUNT, cardId: null, destinationAccountId: null, statementId: null, debtId: null,
  billId: null, referenceMonth: null, incomeId: null, receivableId: null, reversedId: null, nInstallments: 1, source: 'manual', externalId: null, description: 'TED', category: null, counterpart: null,
};

function snapshot(extra: Partial<Snapshot> = {}): Snapshot {
  return {
    accounts: [{ id: ACCOUNT, name: 'Conta Itaú', type: 'checking', inCash: true, inPosition: true }],
    cards: [{ id: CARD, name: 'Itaú Visa', closingDay: 3, dueDay: 10, paymentAccountId: ACCOUNT, archived: false }],
    reportedBalances: [], statements: [], transactions: [], installments: [], bills: [], incomes: [], receivables: [], debts: [], ...extra,
  };
}

function build(proposals: Record<string, Partial<LockedProposal>>, s: Snapshot = snapshot(), siblings: { id: string; data: unknown }[] = []) {
  const inserted: { l: NewTransaction; p: NewInstallment[]; f: NewStatement[] }[] = [];
  const confirmed: [string, string][] = [];
  const counterparts: string[] = [];
  const receivables: unknown[] = [];
  let n = 0;
  const dep: ConfirmationDependencies = {
    proposals: {
      lock: async (_t, id) => (proposals[id] ? ({ id, status: 'pending', data: baseData, missingFields: [], transactionId: null, ...proposals[id] } as LockedProposal) : null),
      markConfirmed: async (_t, id, l) => void confirmed.push([id, l]),
      discard: async () => undefined,
      siblingReceivables: async () => siblings,
      insert: async () => undefined,
    },
    transactions: {
      insert: async (_t, l, p, f) => void inserted.push({ l, p, f }),
      changeCategory: async () => true, setReportedTotal: async () => undefined, forgetReportedTotalOf: async () => undefined, undo: async () => 'undone',
      findOrCreateCounterpart: async (_t, nickname) => (counterparts.push(nickname), 'terceiro-1'),
      insertReceivable: async (_t, a) => void receivables.push(a),
    },
    snapshot: { load: async () => ({ snapshot: s, dataVersion: 1 }) },
    clock: { today: () => civilDate('2027-01-05'), now: () => new Date('2027-01-05T12:00:00Z') },
    ids: () => `id-${++n}`,
  };
  return { dep, inserted, confirmed, counterparts, receivables };
}

describe('confirmProposal', () => {
  it('nonexistent proposal (or another user\'s) → not_found', async () => {
    expect(await confirmProposal(build({}).dep, TX, 'x', { confirmAnyway: false })).toEqual({ type: 'not_found' });
  });

  it('confirms: inserts the transaction and marks the proposal', async () => {
    const m = build({ p1: {} });
    const r = await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false });
    expect(r).toEqual({ type: 'confirmed', transactionId: 'id-1' });
    expect(m.inserted[0]?.l).toMatchObject({ id: 'id-1', type: 'expense', amount: 8490, accountId: ACCOUNT, cardId: null, proposalId: 'p1', installments: 1 });
    expect(m.inserted[0]?.p).toEqual([]);
    expect(m.confirmed).toEqual([['p1', 'id-1']]);
  });

  it('a category chosen on the card replaces the proposed one, only on expenses', async () => {
    const m = build({ p1: {}, p2: { data: { ...baseData, type: 'income', category: null } } });
    await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false, category: 'lazer' });
    await confirmProposal(m.dep, TX, 'p2', { confirmAnyway: false, category: 'lazer' });
    expect(m.inserted.map((x) => x.l.category)).toEqual(['lazer', null]);
  });

  it('an already confirmed proposal returns the previous result without inserting again', async () => {
    const m = build({ p1: { status: 'confirmed', transactionId: 'L9' } });
    expect(await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false })).toEqual({ type: 'already_confirmed', transactionId: 'L9' });
    expect(m.inserted).toEqual([]);
  });

  it('expired or discarded proposal → unavailable', async () => {
    const m = build({ p1: { status: 'expired' } });
    expect(await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false })).toEqual({ type: 'unavailable', status: 'expired' });
  });

  it('missing data → does not confirm', async () => {
    const m = build({ p1: { missingFields: ['amount'], data: { ...baseData, amount: null, totalAmount: null } } });
    expect(await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false })).toEqual({ type: 'missing_data', fields: ['amount'] });
    expect(m.inserted).toEqual([]);
  });

  it('likely duplicate → blocks; with confirmAnyway → confirms keeping the reference', async () => {
    const s = snapshot({
      transactions: [{
        id: 'antigo', type: 'expense', amount: cents(8490), totalAmount: cents(8490), date: civilDate('2027-01-04'), accountId: ACCOUNT,
        cardId: null, destinationAccountId: null, statementId: null, debtId: null, billId: null, referenceMonth: null, incomeId: null,
        receivableId: null, reversedId: null, nInstallments: 1, source: 'manual', externalId: null, category: null, counterpart: null, description: 'Mercado',
      }],
    });
    const locked = build({ p1: {} }, s);
    const r = await confirmProposal(locked.dep, TX, 'p1', { confirmAnyway: false });
    expect(r).toEqual({ type: 'duplicate', suspicions: ['"Mercado" de R$ 84,90 em 04/01/2027'] });
    expect(locked.inserted).toEqual([]);
    const released = build({ p1: {} }, s);
    expect((await confirmProposal(released.dep, TX, 'p1', { confirmAnyway: true })).type).toBe('confirmed');
    expect(released.inserted[0]?.l.duplicateOfId).toBe('antigo');
  });

  it('10x on the card: 10 installments on the right statements and new statements created with the default dates', async () => {
    const data = { ...baseData, amount: 180000, totalAmount: 180000, description: 'TV', paymentMethodId: CARD, paymentMethodType: 'card', installments: 10 };
    const m = build({ p1: { data } });
    await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false });
    const { l, p, f } = m.inserted[0]!;
    expect(l).toMatchObject({ cardId: CARD, accountId: null, installments: 10, totalAmount: 180000 });
    expect(p).toHaveLength(10);
    expect(p.every((x) => x.amount === 18000)).toBe(true);
    expect(p.map((x) => x.referenceMonth)[0]).toBe('2027-02');
    expect(p.map((x) => x.referenceMonth)[9]).toBe('2027-11');
    expect(f).toHaveLength(10);
    expect(f[0]).toMatchObject({ cardId: CARD, referenceMonth: '2027-02', closesAt: '2027-02-03', dueAt: '2027-02-10' });
    expect(p[0]?.statementId).toBe(f[0]?.id);
  });

  it('uses the already known statement instead of creating another', async () => {
    const s = snapshot({ statements: [{ id: 'f-fev', cardId: CARD, referenceMonth: '2027-02' as never, closesAt: civilDate('2027-02-05'), dueAt: civilDate('2027-02-12'), reportedTotal: null }] });
    const data = { ...baseData, amount: 5000, totalAmount: 5000, paymentMethodId: CARD, paymentMethodType: 'card' };
    const m = build({ p1: { data } }, s);
    await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false });
    expect(m.inserted[0]?.f).toEqual([]);
    expect(m.inserted[0]?.p[0]?.statementId).toBe('f-fev');
  });

  it('installments on an account: due dates on the same day of the following months', async () => {
    const data = { ...baseData, amount: 30000, totalAmount: 30000, installments: 3, date: '2027-01-31' };
    const m = build({ p1: { data } });
    await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false });
    expect(m.inserted[0]?.p.map((x) => x.dueAt)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });

  it('counterpart: also confirms the sibling receivables proposal, creating the counterpart', async () => {
    const data = { ...baseData, nicknameCounterpart: 'Maria', amount: 20000, totalAmount: 20000 };
    const sibling = { id: 'p2', data: { ...data, kind: 'receivables', transactionProposalId: 'p1' } };
    const m = build({ p1: { data } }, snapshot(), [sibling]);
    await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false });
    expect(m.counterparts).toEqual(['Maria']);
    expect(m.receivables).toEqual([{ id: expect.any(String), counterpartId: 'terceiro-1', transactionId: 'id-1', amount: 20000 }]);
    expect(m.confirmed.map((c) => c[0])).toEqual(['p1', 'p2']);
  });

  it('a purchase said to be of someone else on the review becomes money they owe, whole', async () => {
    const m = build({ p1: {} });
    await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false, counterpart: 'Bia' });
    expect(m.counterparts).toEqual(['Bia']);
    expect(m.receivables).toEqual([{ id: expect.any(String), counterpartId: 'terceiro-1', transactionId: 'id-1', amount: null }]);
  });

  it('only a purchase can be of someone else', async () => {
    const m = build({ p1: { data: { ...baseData, type: 'income' } } });
    await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false, counterpart: 'Bia' });
    expect(m.receivables).toEqual([]);
  });

  it('a receivables proposal is not confirmed on its own', async () => {
    const m = build({ p2: { data: { ...baseData, kind: 'receivables', transactionProposalId: 'p1' } } });
    expect((await confirmProposal(m.dep, TX, 'p2', { confirmAnyway: false })).type).toBe('unavailable');
  });

  it('a bill payment links the occurrence by the date\'s reference month', async () => {
    const data = { ...baseData, type: 'expense', linkType: 'bill', linkId: 'comp-1', date: '2027-02-05' };
    const m = build({ p1: { data } });
    await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false });
    expect(m.inserted[0]?.l).toMatchObject({ billId: 'comp-1', referenceMonth: '2027-02' });
  });
});

describe('confirmProposal: what is already registered', () => {
  const start = civilDate('2026-01-01');
  const rent = { id: 'rent', description: 'Aluguel', amount: cents(80000), recurrence: 'monthly' as const, dueDay: 7, dueMonth: null, start, end: null };
  const salary = { id: 'salary', description: 'Salário', type: 'fixed' as const, amount: cents(300000), floor: null, day: 5, referenceMonth: null, start, end: null };
  const registered = snapshot({ bills: [rent], incomes: [salary] });
  const pix = { ...baseData, amount: 80000, totalAmount: 80000, description: 'Pix João' };
  const ted = { ...baseData, type: 'income', amount: 300000, totalAmount: 300000, description: 'TED' };
  const january = '2027-01' as ReferenceMonth;

  it('asks before recording, and records nothing', async () => {
    const m = build({ p1: { data: pix }, p2: { data: ted } }, registered);
    expect(await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false })).toMatchObject({ type: 'registered', matches: [{ kind: 'bill', id: 'rent', referenceMonth: '2027-01' }] });
    expect(await confirmProposal(m.dep, TX, 'p2', { confirmAnyway: true })).toMatchObject({ type: 'registered', matches: [{ kind: 'income', id: 'salary' }] });
    expect(m.inserted).toEqual([]);
  });
  it('"it is that one" links it, in the month of the registered one', async () => {
    const m = build({ p1: { data: pix }, p2: { data: { ...ted, date: '2027-01-29' } } }, { ...registered, transactions: [{ ...received, incomeId: 'salary', referenceMonth: january }] });
    expect(await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false, registry: { id: 'rent', referenceMonth: january } })).toMatchObject({ type: 'confirmed', linked: { id: 'rent' } });
    await confirmProposal(m.dep, TX, 'p2', { confirmAnyway: false, registry: { id: 'salary', referenceMonth: '2027-02' as ReferenceMonth } });
    expect(m.inserted.map(({ l }) => [l.billId, l.incomeId, l.referenceMonth])).toEqual([['rent', null, '2027-01'], [null, 'salary', '2027-02']]);
  });
  it('"it is another one" records it apart', async () => {
    const m = build({ p1: { data: pix } }, registered);
    expect(await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false, registry: 'apart' })).toEqual({ type: 'confirmed', transactionId: 'id-1' });
    expect(m.inserted[0]?.l).toMatchObject({ billId: null, referenceMonth: null });
  });
  it('an answer that is no longer possible is asked again or, with nothing left to ask, refused', async () => {
    const answer = { confirmAnyway: false, registry: { id: 'other', referenceMonth: january } };
    expect(await confirmProposal(build({ p1: { data: pix } }, registered).dep, TX, 'p1', answer)).toMatchObject({ type: 'registered' });
    const m = build({ p1: { data: pix } });
    expect(await confirmProposal(m.dep, TX, 'p1', answer)).toEqual({ type: 'unavailable', status: 'registry_changed' });
    expect(m.inserted).toEqual([]);
  });
  it('a possible duplicate is asked first', async () => {
    const s = { ...registered, transactions: [{ ...received, id: 't9', type: 'expense' as const, amount: cents(80000), totalAmount: cents(80000), description: 'Pix' }] };
    expect(await confirmProposal(build({ p1: { data: pix } }, s).dep, TX, 'p1', { confirmAnyway: false })).toMatchObject({ type: 'duplicate' });
    expect(await confirmProposal(build({ p1: { data: pix } }, s).dep, TX, 'p1', { confirmAnyway: true })).toMatchObject({ type: 'registered' });
  });
});
