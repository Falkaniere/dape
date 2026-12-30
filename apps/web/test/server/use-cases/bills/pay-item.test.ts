import { describe, expect, it } from 'vitest';
import { cents, civilDate } from '@dape/core';
import type { Ppm, Snapshot } from '@dape/core';
import type { Tx } from '@/server/ports/db-transaction-executor';
import type { NewTransaction } from '@/server/ports/transactions-repository';
import { handlePayItem } from '@/server/use-cases/bills/pay-item';
import type { ProposalsHandlerDependencies } from '@/server/use-cases/proposals/proposals-handler';

const uuid = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [KEY, ACCOUNT, POWER, CARD, STATEMENT, DEBT] = [1, 2, 3, 4, 5, 6].map(uuid) as [string, string, string, string, string, string];
const credentials = { authorization: 'Bearer bom', cookies: {} };
const d = civilDate;
const purchase = {
  id: 'p', type: 'expense', amount: cents(70000), totalAmount: cents(70000), date: d('2027-01-02'), cardId: CARD, accountId: null, destinationAccountId: null, nInstallments: 1, billId: null,
  incomeId: null, statementId: null, reversedId: null, debtId: null, receivableId: null, referenceMonth: null, counterpart: null, category: null, source: 'manual', externalId: null, description: 'Mercado',
};

function build(extra: Partial<Snapshot> = {}) {
  const inserted: NewTransaction[] = [];
  const events: string[] = [];
  const totals: [string, number | null][] = [];
  const idem = new Map<string, { status: number; resourceId: string | null }>();
  const stored = new Map<string, Record<string, unknown>>();
  let n = 0;
  const snapshot = {
    accounts: [{ id: ACCOUNT, name: 'Conta', type: 'checking', inCash: true, inPosition: true }],
    reportedBalances: [{ accountId: null, debtId: DEBT, date: d('2027-01-01'), amount: cents(500000) }],
    cards: [{ id: CARD, name: 'Nubank', closingDay: 3, dueDay: 10, paymentAccountId: ACCOUNT, archived: false }],
    statements: [{ id: STATEMENT, cardId: CARD, referenceMonth: '2027-01', closesAt: d('2027-01-03'), dueAt: d('2027-01-10'), reportedTotal: null }],
    installments: [], receivables: [], incomes: [], transactions: [purchase],
    debts: [{ id: DEBT, description: 'Cheque especial', rate: 80_000 as Ppm, plannedPayment: cents(30000), dueDay: 20, priority: 1, paidOffAt: null }],
    bills: [{ id: POWER, description: 'Luz', amount: cents(24500), recurrence: 'monthly', dueDay: 15, dueMonth: null, start: d('2026-01-01'), end: null }],
    ...extra,
  };
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (t: Tx) => Promise<unknown>) => fn({} as Tx) },
    verifier: { verify: async (t: string) => { if (t !== 'bom') throw new Error('x'); return { sub: uuid(99), role: 'authenticated' }; } },
    operation: {
      findIdempotency: async (_t: Tx, k: string) => idem.get(k) ?? null,
      recordIdempotency: async (_t: Tx, k: string, _r: string, status: number, resourceId: string | null) => void idem.set(k, { status, resourceId }),
      recordEvent: async (_t: Tx, a: string, e: string) => void events.push(`${a} ${e}`),
    },
    proposals: {
      insert: async (_t: Tx, p: { id: string }) => void stored.set(p.id, { ...p, status: 'pending', transactionId: null }),
      lock: async (_t: Tx, id: string) => stored.get(id) ?? null, markConfirmed: async () => undefined, siblingReceivables: async () => [],
    },
    transactions: {
      insert: async (_t: Tx, l: NewTransaction) => void inserted.push(l),
      setReportedTotal: async (_t: Tx, id: string, total: number | null) => void totals.push([id, total]),
    },
    snapshot: { load: async () => ({ dataVersion: 1, snapshot: { ...snapshot, transactions: [...snapshot.transactions, ...inserted] } }) },
    clock: { today: () => d('2027-01-13'), now: () => new Date() }, ids: () => `id-${++n}`,
  } as unknown as ProposalsHandlerDependencies;
  const pay = (body: object = {}) => handlePayItem(dep, {
    body: { idempotency_key: KEY, kind: 'bill', id: POWER, reference_month: '2027-01', amount_text: '245', date: '2027-01-13', account_id: ACCOUNT, ...body }, credentials,
  });
  return { dep, inserted, events, totals, pay };
}

describe('handlePayItem', () => {
  it('records the bill with the amount, day and account the user gave', async () => {
    const m = build();
    expect((await m.pay({ amount_text: '251,30', date: '2027-01-12' })).status).toBe(201);
    expect(m.inserted).toMatchObject([{ type: 'expense', billId: POWER, referenceMonth: '2027-01', totalAmount: 25130, date: '2027-01-12', accountId: ACCOUNT, description: 'Luz' }]);
    expect(m.events).toEqual(['create transaction']);
  });
  it('a bill paid early or late keeps the month it is for', async () => {
    const early = build();
    await early.pay({ reference_month: '2027-02' });
    expect(early.inserted).toMatchObject([{ referenceMonth: '2027-02', date: '2027-01-13' }]);
    const late = build();
    await late.pay({ reference_month: '2026-12' });
    expect(late.inserted).toMatchObject([{ referenceMonth: '2026-12' }]);
  });
  it('paying less than the statement leaves the rest owed; saying it was settled keeps what the bank charged', async () => {
    const partial = { kind: 'statement', id: STATEMENT, amount_text: '500' };
    const m = build();
    await m.pay(partial);
    await m.pay({ ...partial, idempotency_key: uuid(12), amount_text: '150', settles: true });
    expect(m.inserted.map((t) => t.totalAmount)).toEqual([50000, 15000]);
    expect(m.totals).toEqual([[STATEMENT, 65000]]);
    const full = build();
    await full.pay({ ...partial, amount_text: '700', settles: true });
    expect(full.totals).toEqual([[STATEMENT, 70000]]);
  });
  it('a late statement of an older month can still be paid', async () => {
    const old = { id: STATEMENT, cardId: CARD, referenceMonth: '2026-10', closesAt: d('2026-10-03'), dueAt: d('2026-10-13'), reportedTotal: null };
    const m = build({
      statements: [old] as never, transactions: [{ ...purchase, date: d('2026-10-01') }] as never,
      reportedBalances: ['2026-10-01', '2027-01-10'].map((date) => ({ accountId: ACCOUNT, debtId: null, date: d(date), amount: cents(1) })),
    });
    expect((await m.pay({ kind: 'statement', id: STATEMENT, amount_text: '700', reference_month: '2026-10' })).status).toBe(201);
  });
  it('a statement and a debt are payments, not new expenses', async () => {
    const m = build();
    await m.pay({ kind: 'statement', id: STATEMENT, amount_text: '700' });
    await m.pay({ idempotency_key: uuid(11), kind: 'debt', id: DEBT, amount_text: '300' });
    expect(m.inserted).toMatchObject([
      { type: 'statement_payment', statementId: STATEMENT, description: 'Fatura Nubank', totalAmount: 70000 }, { type: 'debt_payment', debtId: DEBT, totalAmount: 30000 },
    ]);
  });
  it('refuses a statement payment before the closing day: it would not settle it', async () => {
    const m = build();
    expect(await m.pay({ kind: 'statement', id: STATEMENT, date: '2027-01-02' })).toMatchObject({ status: 422, body: { error: { field: 'date', message: expect.stringContaining('fechou em 03/01/2027') } } });
    expect(m.inserted).toEqual([]);
    expect((await m.pay({ kind: 'statement', id: STATEMENT, date: '2027-01-03', amount_text: '500', settles: true })).status).toBe(201);
    expect(m.totals).toEqual([[STATEMENT, 50000]]);
  });
  it('a debt payment counts in the month it is made: next month\'s and one dated before this month are refused', async () => {
    const m = build();
    expect((await m.pay({ kind: 'debt', id: DEBT, reference_month: '2027-02', amount_text: '300' })).status).toBe(409);
    expect(await m.pay({ kind: 'debt', id: DEBT, amount_text: '300', date: '2026-12-30' })).toMatchObject({ status: 422, body: { error: { field: 'date' } } });
    expect(m.inserted).toEqual([]);
  });
  it('a Pix of the same amount may be the statement payment: asks first', async () => {
    const pix = { ...purchase, id: 'pix', cardId: null, accountId: ACCOUNT, date: d('2027-01-12'), description: 'Pix banco' };
    const m = build({ transactions: [purchase, pix] as never });
    const statement = { kind: 'statement', id: STATEMENT, amount_text: '700' };
    expect(await m.pay(statement)).toMatchObject({ status: 409, body: { suspicions: [expect.stringContaining('Pix banco')] } });
    expect((await m.pay({ ...statement, confirm_anyway: true })).status).toBe(201);
  });
  it('refuses a future day, an unknown account and an amount it cannot read', async () => {
    const m = build();
    expect(await m.pay({ date: '2027-01-14' })).toMatchObject({ status: 422, body: { error: { field: 'date' } } });
    expect(await m.pay({ account_id: uuid(50) })).toMatchObject({ status: 422, body: { error: { field: 'account_id' } } });
    expect(await m.pay({ amount_text: 'uns 200' })).toMatchObject({ status: 422 });
    expect(await m.pay({ date: 'hoje' })).toMatchObject({ status: 422 });
    expect(m.inserted).toEqual([]);
  });
  it('refuses what is not to be paid: already paid, another month or not in the list', async () => {
    const m = build();
    await m.pay();
    expect((await m.pay({ idempotency_key: uuid(12) })).status).toBe(409);
    expect((await m.pay({ idempotency_key: uuid(13), reference_month: '2027-05' })).status).toBe(409);
    expect((await m.pay({ idempotency_key: uuid(14), id: uuid(77) })).status).toBe(409);
    expect(m.inserted).toHaveLength(1);
  });
  it('a similar transaction is shown first, and the payment is only recorded when the user insists', async () => {
    const m = build({ transactions: [{ ...purchase, id: 'pix', cardId: null, accountId: ACCOUNT, date: d('2027-01-13'), amount: cents(24500), totalAmount: cents(24500), description: 'Pix energia' }] as never });
    expect(await m.pay()).toMatchObject({ status: 409, body: { suspicions: [expect.stringContaining('Pix energia')] } });
    expect(m.inserted).toEqual([]);
    expect((await m.pay({ confirm_anyway: true })).status).toBe(201);
  });
  it('repeating the request records nothing new', async () => {
    const m = build();
    await m.pay();
    expect(await m.pay()).toMatchObject({ status: 200, body: { transaction_id: expect.any(String), repeated: true } });
    expect(m.inserted).toHaveLength(1);
  });
  it('needs a session, and refuses fields it does not know', async () => {
    const m = build();
    expect((await handlePayItem(m.dep, { body: {}, credentials: { authorization: null, cookies: {} } })).status).toBe(401);
    expect((await m.pay({ user_id: uuid(98) })).status).toBe(422);
  });
});
