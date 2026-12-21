import { describe, expect, it } from 'vitest';
import { cents, dateCivil } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { confirmProposal } from '@/server/use-cases/proposals/confirm-proposal';
import type { ConfirmationDependencies } from '@/server/use-cases/proposals/confirm-proposal';
import type { NewInvoice, NewInstallment, NewEntry } from '@/server/ports/repository-entries';
import type { ProposalBlocked } from '@/server/ports/repository-proposals';
import type { Tx } from '@/server/ports/executor-transactional';

const TX = {} as Tx;
const Account = 'c0000000-0000-4000-8000-000000000001';
const Card = 'c0000000-0000-4000-8000-000000000002';

const dataBase = {
  type: 'expense', value: 8490, valueTotal: 8490, description: 'Mercado', date: '2027-01-05', methodId: Account, methodType: 'account', destinationId: null,
  installments: 1, interestPpm: null, category: null, reversesId: null, linkId: null, linkType: null, counterpartyNickname: null, source: 'chat',
  kind: 'entry', entryIdProposal: null, documentInstallment: null,
};

function snapshot(extra: Partial<Snapshot> = {}): Snapshot {
  return {
    accounts: [{ id: Account, name: 'Conta Itaú', type: 'checking', entersInCash: true, entersInPosition: true }],
    cards: [{ id: Card, name: 'Itaú Visa', dayClosing: 3, dayDueDate: 10, accountPaymentId: Account }],
    balancesProvided: [], invoices: [], entries: [], installments: [], commitments: [], incomes: [], receivable: [], debts: [], ...extra,
  };
}

function build(proposals: Record<string, Partial<ProposalBlocked>>, s: Snapshot = snapshot(), siblings: { id: string; data: unknown }[] = []) {
  const inserted: { l: NewEntry; p: NewInstallment[]; f: NewInvoice[] }[] = [];
  const confirmed: [string, string][] = [];
  const counterparties: string[] = [];
  const receivable: unknown[] = [];
  let n = 0;
  const dep: ConfirmationDependencies = {
    proposals: {
      block: async (_t, id) => (proposals[id] ? ({ id, status: 'pending', data: dataBase, fieldsMissing: [], entryId: null, ...proposals[id] } as ProposalBlocked) : null),
      markConfirmed: async (_t, id, l) => void confirmed.push([id, l]),
      siblingsReceivable: async () => siblings,
      insert: async () => undefined,
    },
    entries: {
      insert: async (_t, l, p, f) => void inserted.push({ l, p, f }),
      undo: async () => 'undone',
      findOrCreateCounterparty: async (_t, nickname) => (counterparties.push(nickname), 'counterparty-1'),
      insertReceivable: async (_t, a) => void receivable.push(a),
    },
    snapshot: { load: async () => ({ snapshot: s, versionData: 1 }) },
    clock: { today: () => dateCivil('2027-01-05'), now: () => new Date('2027-01-05T12:00:00Z') },
    ids: () => `id-${++n}`,
  };
  return { dep, inserted, confirmed, counterparties, receivable };
}

describe('confirmProposal', () => {
  it('a nonexistent proposal (or another user\'s) → not_found', async () => {
    expect(await confirmProposal(build({}).dep, TX, 'x', { confirmAnyway: false })).toEqual({ type: 'not_found' });
  });

  it('confirms: inserts the entry and marks the proposal', async () => {
    const m = build({ p1: {} });
    const r = await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false });
    expect(r).toEqual({ type: 'confirmed', entryId: 'id-1' });
    expect(m.inserted[0]?.l).toMatchObject({ id: 'id-1', type: 'expense', value: 8490, accountId: Account, cardId: null, proposalId: 'p1', installments: 1 });
    expect(m.inserted[0]?.p).toEqual([]);
    expect(m.confirmed).toEqual([['p1', 'id-1']]);
  });

  it('an already confirmed proposal returns the previous result without inserting again', async () => {
    const m = build({ p1: { status: 'confirmed', entryId: 'L9' } });
    expect(await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false })).toEqual({ type: 'already_confirmed', entryId: 'L9' });
    expect(m.inserted).toEqual([]);
  });

  it('an expired or discarded proposal → unavailable', async () => {
    const m = build({ p1: { status: 'expired' } });
    expect(await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false })).toEqual({ type: 'unavailable', status: 'expired' });
  });

  it('missing data → does not confirm', async () => {
    const m = build({ p1: { fieldsMissing: ['value'], data: { ...dataBase, value: null, valueTotal: null } } });
    expect(await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false })).toEqual({ type: 'missing_data', fields: ['value'] });
    expect(m.inserted).toEqual([]);
  });

  it('probable duplicate → blocks; with confirmAnyway → confirms keeping the reference', async () => {
    const s = snapshot({
      entries: [{
        id: 'old', type: 'expense', value: cents(8490), valueTotal: cents(8490), date: dateCivil('2027-01-04'), accountId: Account,
        cardId: null, accountDestinationId: null, invoiceId: null, debtId: null, commitmentId: null, period: null, incomeId: null,
        receivableId: null, reversesId: null, nInstallments: 1, source: 'manual', idExternal: null, description: 'Mercado',
      }],
    });
    const blocked = build({ p1: {} }, s);
    const r = await confirmProposal(blocked.dep, TX, 'p1', { confirmAnyway: false });
    expect(r).toEqual({ type: 'duplicate', suspicious: ['"Mercado" de R$ 84,90 em 04/01/2027'] });
    expect(blocked.inserted).toEqual([]);
    const released = build({ p1: {} }, s);
    expect((await confirmProposal(released.dep, TX, 'p1', { confirmAnyway: true })).type).toBe('confirmed');
    expect(released.inserted[0]?.l.idDuplicate).toBe('old');
  });

  it('10x on the card: 10 installments on the right invoices and new invoices created with the default dates', async () => {
    const data = { ...dataBase, value: 180000, valueTotal: 180000, description: 'TV', methodId: Card, methodType: 'card', installments: 10 };
    const m = build({ p1: { data } });
    await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false });
    const { l, p, f } = m.inserted[0]!;
    expect(l).toMatchObject({ cardId: Card, accountId: null, installments: 10, valueTotal: 180000 });
    expect(p).toHaveLength(10);
    expect(p.every((x) => x.value === 18000)).toBe(true);
    expect(p.map((x) => x.period)[0]).toBe('2027-02');
    expect(p.map((x) => x.period)[9]).toBe('2027-11');
    expect(f).toHaveLength(10);
    expect(f[0]).toMatchObject({ cardId: Card, period: '2027-02', closesAt: '2027-02-03', dueAt: '2027-02-10' });
    expect(p[0]?.invoiceId).toBe(f[0]?.id);
  });

  it('uses the already known invoice instead of creating another', async () => {
    const s = snapshot({ invoices: [{ id: 'f-feb', cardId: Card, period: '2027-02' as never, closesAt: dateCivil('2027-02-05'), dueAt: dateCivil('2027-02-12'), totalProvided: null }] });
    const data = { ...dataBase, value: 5000, valueTotal: 5000, methodId: Card, methodType: 'card' };
    const m = build({ p1: { data } }, s);
    await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false });
    expect(m.inserted[0]?.f).toEqual([]);
    expect(m.inserted[0]?.p[0]?.invoiceId).toBe('f-feb');
  });

  it('installments on an account: due dates on the same day of the following months', async () => {
    const data = { ...dataBase, value: 30000, valueTotal: 30000, installments: 3, date: '2027-01-31' };
    const m = build({ p1: { data } });
    await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false });
    expect(m.inserted[0]?.p.map((x) => x.dueAt)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });

  it('counterparty: also confirms the sibling receivable proposal, creating the counterparty', async () => {
    const data = { ...dataBase, counterpartyNickname: 'Maria', value: 20000, valueTotal: 20000 };
    const sibling = { id: 'p2', data: { ...data, kind: 'receivable', entryIdProposal: 'p1' } };
    const m = build({ p1: { data } }, snapshot(), [sibling]);
    await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false });
    expect(m.counterparties).toEqual(['Maria']);
    expect(m.receivable).toEqual([{ id: expect.any(String), counterpartyId: 'counterparty-1', entryId: 'id-1', value: 20000 }]);
    expect(m.confirmed.map((c) => c[0])).toEqual(['p1', 'p2']);
  });

  it('a receivable proposal is not confirmed on its own', async () => {
    const m = build({ p2: { data: { ...dataBase, kind: 'receivable', entryIdProposal: 'p1' } } });
    expect((await confirmProposal(m.dep, TX, 'p2', { confirmAnyway: false })).type).toBe('unavailable');
  });

  it('a commitment payment links the occurrence by the date\'s period', async () => {
    const data = { ...dataBase, type: 'expense', linkType: 'commitment', linkId: 'comp-1', date: '2027-02-05' };
    const m = build({ p1: { data } });
    await confirmProposal(m.dep, TX, 'p1', { confirmAnyway: false });
    expect(m.inserted[0]?.l).toMatchObject({ commitmentId: 'comp-1', period: '2027-02' });
  });
});
