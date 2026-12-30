import { describe, expect, it } from 'vitest';
import { cents, civilDate } from '@dape/core';
import type { Tx } from '@/server/ports/db-transaction-executor';
import { handleSettleStatement } from '@/server/use-cases/bills/settle-statement';
import type { ProposalsHandlerDependencies } from '@/server/use-cases/proposals/proposals-handler';

const ID = 'a0000000-0000-4000-8000-000000000001';
const credentials = { authorization: 'Bearer bom', cookies: {} };
const d = civilDate;

function build({ paid = [] as [string, number][], reportedTotal = null as number | null, today = '2027-01-13' } = {}) {
  const totals: (number | null)[] = [];
  const events: string[] = [];
  const base = { cardId: null, nInstallments: 1, reversedId: null, counterpart: null, category: null };
  const snapshot = {
    cards: [{ id: 'c', closingDay: 3, dueDay: 10, paymentAccountId: 'a', archived: false }], installments: [],
    statements: [{ id: ID, cardId: 'c', referenceMonth: '2027-01', closesAt: d('2027-01-03'), dueAt: d('2027-01-11'), reportedTotal }],
    transactions: [
      { ...base, id: 'p', type: 'expense', cardId: 'c', date: d('2027-01-02'), totalAmount: cents(70000) },
      ...paid.map(([date, amount], i) => ({ ...base, id: `f${i}`, type: 'statement_payment', statementId: ID, date: d(date), totalAmount: cents(amount) })),
    ],
  };
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (t: Tx) => Promise<unknown>) => fn({} as Tx) },
    verifier: { verify: async (t: string) => { if (t !== 'bom') throw new Error('x'); return { sub: ID, role: 'authenticated' }; } },
    operation: { recordEvent: async (_t: Tx, a: string, e: string) => void events.push(`${a} ${e}`) },
    transactions: { setReportedTotal: async (_t: Tx, _id: string, total: number | null) => void totals.push(total) },
    snapshot: { load: async () => ({ snapshot }) }, clock: { today: () => d(today) },
  } as unknown as ProposalsHandlerDependencies;
  return { totals, events, send: (body: unknown, who: object = credentials) => handleSettleStatement(dep, { body, credentials: who as never }) };
}

describe('handleSettleStatement', () => {
  it('keeps what was paid as what the bank charged, without another payment', async () => {
    const m = build({ paid: [['2026-12-30', 10000], ['2027-01-11', 40000]] });
    expect(await m.send({ id: ID, settled: true })).toEqual({ status: 200, body: { id: ID, settled: true } });
    expect([m.totals, m.events]).toEqual([[50000], ['update statement']]);
  });
  it('the closing day already counts as closed, for today and for the payment', async () => {
    expect((await build({ today: '2027-01-03', paid: [['2027-01-03', 40000]] }).send({ id: ID, settled: true })).status).toBe(200);
    expect((await build({ today: '2027-01-02', paid: [['2027-01-02', 40000]] }).send({ id: ID, settled: true })).status).toBe(409);
  });
  it('can be taken back, and saying it twice changes nothing', async () => {
    const m = build({ paid: [['2027-01-11', 50000]], reportedTotal: 50000 });
    expect((await m.send({ id: ID, settled: true })).status).toBe(200);
    expect(m.totals).toEqual([]);
    expect((await m.send({ id: ID, settled: false })).status).toBe(200);
    expect(m.totals).toEqual([null]);
  });
  it('is not a way to settle a statement without a payment after the closing, or one that is not there', async () => {
    expect((await build().send({ id: ID, settled: true })).status).toBe(409);
    expect((await build({ paid: [['2026-12-30', 10000]] }).send({ id: ID, settled: true })).status).toBe(409);
    expect((await build().send({ id: ID.replace('1', '2'), settled: false })).status).toBe(409);
  });
  it('refuses a wrong body and who has no session', async () => {
    expect((await build().send({ id: ID, settled: true, user_id: ID })).status).toBe(422);
    expect((await build().send({ id: ID, settled: true }, { authorization: null, cookies: {} })).status).toBe(401);
  });
});
