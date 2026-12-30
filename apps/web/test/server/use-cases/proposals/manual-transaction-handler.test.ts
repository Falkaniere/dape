import { describe, expect, it } from 'vitest';
import { handleManualTransaction } from '@/server/use-cases/proposals/manual-transaction-handler';
import type { ProposalsHandlerDependencies } from '@/server/use-cases/proposals/proposals-handler';
import type { Tx } from '@/server/ports/db-transaction-executor';

const KEY = '01890000-0000-7000-8000-000000000001';
const REPLACED = 'd0000000-0000-4000-8000-000000000001';
const ACCOUNT = 'c0000000-0000-4000-8000-000000000001';
const OLD = 'd0000000-0000-4000-8000-000000000002';
const BILL = 'c0000000-0000-4000-8000-000000000003';
const CARD = 'c0000000-0000-4000-8000-000000000002';
const good = { authorization: 'Bearer bom', cookies: {} };
const body = (over = {}) => ({
  idempotency_key: KEY, type: 'expense', amount_text: '84,90', description: 'Mercado', date_text: null, payment_method_id: ACCOUNT, destination_id: null,
  installments_text: null, interest_text: null, category: null, reversed_transaction_id: null, link_id: null, nickname_counterpart: null, ...over,
});

function build(replaced: 'pending' | 'confirmed' | null = null, recorded: { transactions?: unknown[]; installments?: unknown[]; receivables?: unknown[]; bills?: unknown[] } = {}, undo = 'undone') {
  const undone: string[] = [];
  const inserted: { category: string | null; receivableId: string | null }[] = [];
  const months: string[] = [];
  const idem = new Map<string, { status: number; resourceId: string | null }>();
  const events: string[] = [];
  let transactions = 0;
  let n = 0;
  const discarded: string[] = [];
  const stored = new Map<string, never>();
  if (replaced !== null) stored.set(REPLACED, { id: REPLACED, status: replaced, data: {}, missingFields: [], transactionId: null } as never);
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (t: Tx) => Promise<unknown>) => fn({} as Tx) },
    verifier: { verify: async (t: string) => { if (t !== 'bom') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' }; } },
    operation: {
      findIdempotency: async (_t: Tx, k: string) => idem.get(k) ?? null,
      recordIdempotency: async (_t: Tx, k: string, _r: string, s: number, id: string | null) => void idem.set(k, { status: s, resourceId: id }),
      recordEvent: async (_t: Tx, a: string) => void events.push(a),
    },
    proposals: {
      insert: async (_t: Tx, p: { id: string }) => void stored.set(p.id, { id: p.id, status: 'pending', data: (p as never as { data: never }).data, missingFields: (p as never as { missingFields: never }).missingFields, transactionId: null } as never),
      lock: async (_t: Tx, id: string) => stored.get(id) ?? null,
      markConfirmed: async () => undefined, siblingReceivables: async (_t: Tx, id: string) => (id === REPLACED ? [{ id: 'sibling', data: {} }] : []),
      discard: async (_t: Tx, ids: string[]) => void discarded.push(...ids),
    },
    transactions: { insert: async (_t: Tx, l: never, installments: { referenceMonth: string }[]) => { transactions++; inserted.push(l); months.push(...installments.map((i) => i.referenceMonth)); },
      undo: async (_t: Tx, id: string) => { undone.push(id); return undo; }, forgetReportedTotalOf: async () => undefined, findOrCreateCounterpart: async () => 't', insertReceivable: async () => undefined },
    snapshot: { load: async () => ({ dataVersion: 1, snapshot: { accounts: [{ id: ACCOUNT, name: 'Itaú', type: 'checking', inCash: true, inPosition: true }], cards: [{ id: CARD, name: 'Visa', closingDay: 3, dueDay: 10, paymentAccountId: ACCOUNT, archived: false }], reportedBalances: [], statements: [], bills: [], incomes: [], debts: [], receivables: [], installments: [],
      transactions: [], ...recorded, ...(undone.length > 0 && { transactions: (recorded.transactions ?? []).filter((x) => !undone.includes((x as { id: string }).id)) }) } }) },
    clock: { today: () => '2027-01-05', now: () => new Date() },
    ids: () => `id-${++n}`,
  } as unknown as ProposalsHandlerDependencies;
  return { dep, events, discarded, undone, inserted, months, total: () => transactions };
}

describe('handleManualTransaction', () => {
  it('without a session → 401', async () => {
    expect((await handleManualTransaction(build().dep, { body: body(), credentials: { authorization: null, cookies: {} }, headerKey: null })).status).toBe(401);
  });
  it('creates with 201, records the event and idempotency', async () => {
    const m = build();
    const r = await handleManualTransaction(m.dep, { body: body(), credentials: good, headerKey: null });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ summary: 'R$ 84,90 · Mercado · hoje · Itaú' });
    expect(m.events).toEqual(['create']);
  });
  it('a registered bill recorded by hand: 409 with the question, then the answer', async () => {
    const bills = [{ id: BILL, description: 'Aluguel', amount: 80000, recurrence: 'monthly', dueDay: 7, dueMonth: null, start: '2026-01-01', end: null }];
    const m = build(null, { bills });
    const pix = { amount_text: '800', description: 'Pix' };
    const asked = await handleManualTransaction(m.dep, { body: body(pix), credentials: good, headerKey: null });
    expect(asked).toMatchObject({ status: 409, body: { error: { field: 'registered' }, matches: [{ kind: 'bill', id: BILL, reference_month: '2027-01' }] } });
    expect(m.total()).toBe(0);
    const answered = await handleManualTransaction(m.dep, { body: body({ ...pix, registry: { id: BILL, reference_month: '2027-01' } }), credentials: good, headerKey: null });
    expect(answered.status).toBe(201);
    expect(m.inserted[0]).toMatchObject({ billId: BILL });
  });
  it('double click (same key) creates 1 transaction', async () => {
    const m = build();
    const a = await handleManualTransaction(m.dep, { body: body(), credentials: good, headerKey: null });
    const b = await handleManualTransaction(m.dep, { body: body(), credentials: good, headerKey: null });
    expect(b.status).toBe(200);
    expect((b.body as { transaction_id: string }).transaction_id).toBe((a.body as { transaction_id: string }).transaction_id);
    expect(m.total()).toBe(1);
  });
  it('a correction discards the replaced proposal and the receivables tied to it', async () => {
    const m = build('pending');
    const r = await handleManualTransaction(m.dep, { body: body({ replaces_proposal_id: REPLACED }), credentials: good, headerKey: null });
    expect(r.status).toBe(201);
    expect(m.discarded).toEqual([REPLACED, 'sibling']);
  });
  it.each(['confirmed', null] as const)('correcting a proposal that is %s creates nothing', async (status) => {
    const m = build(status);
    const r = await handleManualTransaction(m.dep, { body: body({ replaces_proposal_id: REPLACED }), credentials: good, headerKey: null });
    expect(r).toMatchObject({ status: 409, body: { error: { field: 'replaces_proposal_id' } } });
    expect(m.total()).toBe(0);
    expect(m.discarded).toEqual([]);
  });
  it('a correction that still misses data keeps the original proposal', async () => {
    const m = build('pending');
    expect((await handleManualTransaction(m.dep, { body: body({ replaces_proposal_id: REPLACED, amount_text: 'uns 80' }), credentials: good, headerKey: null })).status).toBe(422);
    expect(m.discarded).toEqual([]);
  });
  describe('correcting a recorded transaction', () => {
    const old = {
      id: OLD, type: 'expense', amount: 8490, totalAmount: 8490, date: '2027-01-05', accountId: null, cardId: CARD, destinationAccountId: null, statementId: null, debtId: null, billId: null,
      referenceMonth: null, incomeId: null, receivableId: null, reversedId: null, nInstallments: 1, source: 'pdf', externalId: null, description: 'Mercado', category: null, counterpart: null,
    };
    const stored = { transactions: [old], installments: [{ transactionId: OLD, number: 1, total: 1, amount: 8490, statementId: null, dueAt: null, referenceMonth: '2027-01' }] };
    const correct = (m: ReturnType<typeof build>, over = {}) =>
      handleManualTransaction(m.dep, { body: body({ replaces_transaction_id: OLD, payment_method_id: CARD, date_text: '05/01/2027', ...over }), credentials: good, headerKey: null });

    it('undoes the old one and records the new one, without calling it a duplicate of itself', async () => {
      const m = build(null, stored);
      expect((await correct(m, { category: 'Presentes' })).status).toBe(201);
      expect(m.undone).toEqual([OLD]);
      expect(m.inserted).toMatchObject([{ category: 'Presentes', totalAmount: 8490 }]);
      expect(m.events).toEqual(['undo', 'create']);
    });
    it('keeps the statement the purchase was on while the date and the card are the same', async () => {
      const m = build(null, stored);
      await correct(m, { amount_text: '90' });
      expect(m.months).toEqual(['2027-01']);
      const moved = build(null, stored);
      await correct(moved, { date_text: '04/01/2027' });
      expect(moved.months).toEqual(['2027-02']);
    });
    it.each(['already_undone', 'not_found'])('one that is %s → 409 and nothing is created', async (result) => {
      const m = build(null, stored, result);
      expect(await correct(m)).toMatchObject({ status: 409, body: { error: { field: 'replaces_transaction_id' } } });
      expect(m.total()).toBe(0);
    });
    it.each([{ nInstallments: 3 }, { type: 'statement_payment' }])('what the screen does not offer to correct is refused here too: %o', async (over) => {
      const m = build(null, { ...stored, transactions: [{ ...old, ...over }] });
      expect(await correct(m)).toMatchObject({ status: 409, body: { error: { field: 'replaces_transaction_id' } } });
      expect(m.undone).toEqual([]);
    });
    it('one with a refund or already paid back → 409: the correction would lose it', async () => {
      const refund = build(null, { ...stored, transactions: [old, { ...old, id: 'r', type: 'reversal', reversedId: OLD }] });
      expect((await correct(refund)).status).toBe(409);
      const paid = build(null, { ...stored, receivables: [{ id: 'rec', transactionId: OLD, amount: 8490, combinedDate: null, paidOffAt: null }], transactions: [old, { ...old, id: 'p', type: 'income', receivableId: 'rec' }] });
      expect((await correct(paid)).status).toBe(409);
      expect([...refund.undone, ...paid.undone]).toEqual([]);
    });
  });
  it('an income can say which debt of someone else it pays back', async () => {
    const id = 'e0000000-0000-4000-8000-000000000001';
    const m = build(null, { receivables: [{ id, transactionId: OLD, amount: 24000, combinedDate: null, paidOffAt: null }] });
    const r = await handleManualTransaction(m.dep, { body: body({ type: 'income', link_id: id }), credentials: good, headerKey: null });
    expect(r.status).toBe(201);
    expect(m.inserted).toMatchObject([{ receivableId: id }]);
    const expense = await handleManualTransaction(build(null, { receivables: [{ id, transactionId: OLD, amount: 1, combinedDate: null, paidOffAt: null }] }).dep, { body: body({ link_id: id }), credentials: good, headerKey: null });
    expect(expense.status).toBe(422);
  });
  it('a category that is only spaces is none', async () => {
    const m = build();
    await handleManualTransaction(m.dep, { body: body({ category: '  ' }), credentials: good, headerKey: null });
    expect(m.inserted).toMatchObject([{ category: null }]);
  });
  it('missing data → 422 with the questions', async () => {
    const r = await handleManualTransaction(build().dep, { body: body({ amount_text: 'uns 80' }), credentials: good, headerKey: null });
    expect(r.status).toBe(422);
    expect(JSON.stringify(r.body)).toContain('valor exato');
  });
  it('a body with an owner field is rejected', async () => {
    const r = await handleManualTransaction(build().dep, { body: body({ user_id: ACCOUNT }), credentials: good, headerKey: null });
    expect(r).toMatchObject({ status: 422, body: { error: { field: 'user_id' } } });
  });
  it('without an idempotency key → 422', async () => {
    const withoutKey: Record<string, unknown> = body();
    delete withoutKey['idempotency_key'];
    expect((await handleManualTransaction(build().dep, { body: withoutKey, credentials: good, headerKey: null })).status).toBe(422);
  });
});
