import { describe, expect, it } from 'vitest';
import { cents, civilDate } from '@dape/core';
import type { Tx } from '@/server/ports/db-transaction-executor';
import { handleMoveReserve } from '@/server/use-cases/registry/move-reserve';
import type { MoveReserveDependencies } from '@/server/use-cases/registry/move-reserve';

const [USER, CHECKING, RESERVE, KEY] = ['a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000004'];
const d = civilDate;

function build({ previous = false, reserveReported = true } = {}) {
  const inserted: unknown[] = [];
  const recorded: string[] = [];
  const snapshot = {
    accounts: [{ id: CHECKING, name: 'Conta', type: 'checking', inCash: true }, { id: RESERVE, name: 'Reserva', type: 'reserve', inCash: false }],
    reportedBalances: [{ accountId: CHECKING, debtId: null, date: d('2027-01-13'), amount: cents(124500) }, ...(reserveReported ? [{ accountId: RESERVE, debtId: null, date: d('2027-01-01'), amount: cents(300000) }] : [])],
    cards: [], statements: [], transactions: [], installments: [], bills: [], incomes: [], receivables: [], debts: [],
  };
  let id = 0;
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (t: Tx) => Promise<unknown>) => fn({} as Tx) },
    verifier: { verify: async (t: string) => { if (t !== 'bom') throw new Error('x'); return { sub: USER, role: 'authenticated' }; } },
    operation: { findIdempotency: async () => (previous ? { status: 201, resourceId: 'old' } : null), recordIdempotency: async () => void recorded.push('key'), recordEvent: async (_t: Tx, a: string, e: string) => void recorded.push(`${a} ${e}`) },
    snapshot: { load: async () => ({ snapshot }) }, repo: { insert: async (_t: Tx, l: unknown) => void inserted.push(l) },
    clock: { today: () => d('2027-01-13') }, ids: () => `id-${++id}`,
  } as unknown as MoveReserveDependencies;
  const send = (body: object = {}, authorization = 'Bearer bom') => handleMoveReserve(dep, {
    body: { idempotency_key: KEY, reserve_account_id: RESERVE, account_id: CHECKING, amount_text: '400', direction: 'use', ...body }, credentials: { authorization, cookies: {} },
  });
  return { send, inserted, recorded };
}

describe('handleMoveReserve', () => {
  it('reports both balances of today at once: the reserve down and the account up', async () => {
    const m = build();
    expect((await m.send()).status).toBe(201);
    expect(m.inserted).toMatchObject([
      { type: 'balances', accountId: RESERVE, date: '2027-01-13', amount: 260000 },
      { type: 'balances', accountId: CHECKING, date: '2027-01-13', amount: 164500 },
    ]);
    expect(m.recorded).toContain('create balances');
  });
  it('putting money in goes the other way', async () => {
    const m = build();
    await m.send({ direction: 'save' });
    expect(m.inserted).toMatchObject([{ amount: 340000 }, { amount: 84500 }]);
  });
  it('never takes more than there is', async () => {
    const m = build();
    expect(await m.send({ amount_text: '3.001' })).toMatchObject({ status: 409, body: { error: { message: 'A reserva tem R$ 3.000.' } } });
    expect(await m.send({ direction: 'save', amount_text: '1.246' })).toMatchObject({ status: 409, body: { error: { message: 'A conta tem R$ 1.245.' } } });
    expect(m.inserted).toEqual([]);
  });
  it('the same request twice moves once', async () => {
    const m = build({ previous: true });
    expect(await m.send()).toEqual({ status: 201, body: { id: 'old', repeated: true } });
    expect(m.inserted).toEqual([]);
  });
  it('refuses without a session, a wrong body, another kind of account or an unknown balance', async () => {
    expect((await build().send({}, 'Bearer mau')).status).toBe(401);
    expect((await build().send({ amount_text: '0' })).status).toBe(422);
    expect((await build().send({ direction: 'x' })).status).toBe(422);
    expect((await build().send({ reserve_account_id: CHECKING })).status).toBe(404);
    expect((await build().send({ account_id: RESERVE })).status).toBe(404);
    expect((await build({ reserveReported: false }).send()).status).toBe(409);
  });
});
