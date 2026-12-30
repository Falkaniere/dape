import { describe, expect, it } from 'vitest';
import { cents, civilDate } from '@dape/core';
import type { Tx } from '@/server/ports/db-transaction-executor';
import type { NewTransaction } from '@/server/ports/transactions-repository';
import type { ProposalsHandlerDependencies } from '@/server/use-cases/proposals/proposals-handler';
import { handleSettleMonth } from '@/server/use-cases/settlement/settle-month';

const KEY = '01890000-0000-7000-8000-000000000001';
const RENT = 'b0000000-0000-4000-8000-000000000001';
const POWER = 'b0000000-0000-4000-8000-000000000002';
const SALARY = 'e0000000-0000-4000-8000-000000000001';
const CARD = 'c0000000-0000-4000-8000-000000000001';
const STATEMENT = 'f0000000-0000-4000-8000-000000000001';
const credentials = { authorization: 'Bearer bom', cookies: {} };
const start = civilDate('2026-12-27');
const bill = (id: string, description: string, dueDay: number) => ({ id, description, amount: cents(120050), recurrence: 'monthly', dueDay, dueMonth: null, start, end: null });

function build(card: { cards: object[]; statements: object[]; transactions: object[] } = { cards: [], statements: [], transactions: [] }) {
  const inserted: NewTransaction[] = [];
  const events: string[] = [];
  const idem = new Map<string, unknown>();
  const stored = new Map<string, Record<string, unknown>>();
  let n = 0;
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (t: Tx) => Promise<unknown>) => fn({} as Tx) },
    verifier: { verify: async (t: string) => { if (t !== 'bom') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' }; } },
    operation: {
      findIdempotency: async (_t: Tx, k: string) => idem.get(k) ?? null,
      recordIdempotency: async (_t: Tx, k: string) => void idem.set(k, { status: 200, resourceId: null }),
      recordEvent: async (_t: Tx, a: string, e: string) => void events.push(`${a} ${e}`),
    },
    proposals: {
      insert: async (_t: Tx, p: { id: string }) => void stored.set(p.id, { ...p, status: 'pending', transactionId: null }),
      lock: async (_t: Tx, id: string) => stored.get(id) ?? null,
      markConfirmed: async () => undefined, siblingReceivables: async () => [],
    },
    transactions: { insert: async (_t: Tx, l: NewTransaction) => void inserted.push(l), setReportedTotal: async () => undefined },
    snapshot: {
      load: async () => ({
        dataVersion: 1,
        snapshot: {
          accounts: [{ id: 'cc', name: 'Conta', type: 'checking', inCash: true, inPosition: true }],
          reportedBalances: [{ accountId: 'cc', debtId: null, date: start, amount: cents(5000) }],
          cards: card.cards, statements: card.statements, installments: [], receivables: [], debts: [], transactions: [...card.transactions, ...inserted],
          bills: [bill(RENT, 'Aluguel', 10), bill(POWER, 'Luz', 10)],
          incomes: [{ id: SALARY, type: 'fixed', amount: cents(850000), floor: null, day: 30, referenceMonth: null, start, end: null }],
        },
      }),
    },
    clock: { today: () => civilDate('2026-12-28'), now: () => new Date() },
    ids: () => `id-${++n}`,
  } as unknown as ProposalsHandlerDependencies;
  const settle = (body: object, key = KEY) => handleSettleMonth(dep, { body: { idempotency_key: key, ...body }, credentials });
  return { dep, inserted, events, settle };
}

describe('handleSettleMonth', () => {
  it('records the chosen bills and incomes up to the day of the balance, so the balance does not change', async () => {
    const m = build();
    const r = await m.settle({ ids: [RENT, SALARY] });
    expect(r.status).toBe(200);
    expect((r.body as { transaction_ids: string[] }).transaction_ids).toHaveLength(2);
    expect(m.inserted).toMatchObject([
      { type: 'expense', billId: RENT, incomeId: null, referenceMonth: '2026-12', date: '2026-12-10', totalAmount: 120050, accountId: 'cc', description: 'Aluguel' },
      { type: 'income', billId: null, incomeId: SALARY, referenceMonth: '2026-12', date: '2026-12-27', totalAmount: 850000, accountId: 'cc' },
    ]);
    expect(m.events).toEqual(['create transaction', 'create transaction']);
  });
  it('records a statement as paid from the account of the card, not as a new expense', async () => {
    const m = build({
      cards: [{ id: CARD, name: 'Nubank', closingDay: 10, dueDay: 21, paymentAccountId: 'cc', archived: false }],
      statements: [{ id: STATEMENT, cardId: CARD, referenceMonth: '2026-12', closesAt: civilDate('2026-12-10'), dueAt: civilDate('2026-12-21'), reportedTotal: null }],
      transactions: [{ id: 'p', type: 'expense', totalAmount: cents(70000), date: civilDate('2026-12-05'), cardId: CARD, accountId: null, nInstallments: 1, billId: null, incomeId: null, statementId: null, reversedId: null, counterpart: null, category: null }],
    });
    expect((await m.settle({ ids: [STATEMENT] })).status).toBe(200);
    expect(m.inserted).toMatchObject([{ type: 'statement_payment', statementId: STATEMENT, date: '2026-12-21', totalAmount: 70000, accountId: 'cc', cardId: null }]);
  });
  it('two bills of the same amount and day are not taken as duplicates', async () => {
    const m = build();
    await m.settle({ ids: [RENT, POWER] });
    expect(m.inserted).toHaveLength(2);
  });
  it('repeating the request, or settling what is already settled, records nothing new', async () => {
    const m = build();
    await m.settle({ ids: [RENT] });
    expect(await m.settle({ ids: [RENT] })).toMatchObject({ status: 200, body: { repeated: true } });
    expect(await m.settle({ ids: [RENT] }, KEY.replace(/1$/, '2'))).toMatchObject({ status: 409 });
    expect(m.inserted).toHaveLength(1);
  });
  it('refuses the whole request when one item is not pending', async () => {
    const m = build();
    expect((await m.settle({ ids: [RENT, KEY] })).status).toBe(409);
    expect(m.inserted).toHaveLength(0);
  });
  it('refuses unknown fields, an empty choice and a missing session', async () => {
    const m = build();
    expect((await m.settle({ ids: [RENT], user_id: 'x' })).status).toBe(422);
    expect((await m.settle({ ids: [] })).status).toBe(422);
    expect((await handleSettleMonth(m.dep, { body: {}, credentials: { authorization: null, cookies: {} } })).status).toBe(401);
  });
});
