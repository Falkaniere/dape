import { describe, expect, it } from 'vitest';
import { cents, civilDate, referenceMonth } from '@dape/core';
import type { NewBillChange } from '@/server/ports/bill-changes-repository';
import type { Tx } from '@/server/ports/db-transaction-executor';
import { handleEditBill } from '@/server/use-cases/bills/edit-bill';
import type { EditBillDependencies } from '@/server/use-cases/bills/edit-bill';

const BILL = 'a0000000-0000-4000-8000-000000000001';
const KEY = 'a0000000-0000-4000-8000-000000000002';

function build({ repeated = false } = {}) {
  const written: (NewBillChange | string)[] = [];
  const events: string[] = [];
  const keys: string[] = [];
  const snapshot = {
    bills: [{
      id: BILL, description: 'Aluguel', amount: cents(260000), recurrence: 'monthly', dueDay: 5, dueMonth: null, start: civilDate('2026-06-01'), end: null,
      changes: [{ from: referenceMonth('2027-06'), amount: cents(300000), dueDay: 5 }],
    }],
    transactions: [{ billId: BILL, referenceMonth: '2027-01' }],
  };
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (t: Tx) => Promise<unknown>) => fn({} as Tx) },
    verifier: { verify: async (t: string) => { if (t !== 'bom') throw new Error('x'); return { sub: BILL, role: 'authenticated' }; } },
    operation: {
      findIdempotency: async () => (repeated ? { status: 200, resourceId: BILL } : null),
      recordIdempotency: async (_t: Tx, k: string, route: string) => void keys.push(`${k} ${route}`),
      recordEvent: async (_t: Tx, a: string, e: string) => void events.push(`${a} ${e}`),
    },
    snapshot: { load: async () => ({ snapshot }) },
    changes: { rename: async (_t: Tx, _id: string, name: string) => void written.push(name), insert: async (_t: Tx, c: NewBillChange) => void written.push(c) },
    clock: { today: () => civilDate('2027-01-13') }, ids: () => 'new',
  } as unknown as EditBillDependencies;
  const send = (body: object = {}, authorization = 'Bearer bom') => handleEditBill(dep, {
    body: { idempotency_key: KEY, id: BILL, description: 'Aluguel', amount_text: '2.800,00', due_day: 8, from_month: '2027-02', ...body }, credentials: { authorization, cookies: {} },
  });
  return { send, written, events, keys };
}

describe('handleEditBill', () => {
  it('records the new amount and day from the chosen month on', async () => {
    const m = build();
    expect(await m.send()).toEqual({ status: 200, body: { id: BILL } });
    expect(m.written).toEqual([{ id: 'new', billId: BILL, from: '2027-02', amount: 280000, dueDay: 8 }]);
    expect(m.events).toEqual(['update bill']);
    expect(m.keys).toEqual([`${KEY} /api/bills/changes`]);
  });
  it('a new name alone does not touch a change scheduled for later', async () => {
    const m = build();
    await m.send({ description: ' Aluguel novo ', amount_text: '2600', due_day: 5 });
    expect(m.written).toEqual(['Aluguel novo']);
  });
  it('a scheduled change can be taken back from its own month', async () => {
    const m = build();
    await m.send({ amount_text: '2600', due_day: 5, from_month: '2027-06' });
    expect(m.written).toMatchObject([{ from: '2027-06', amount: 260000 }]);
  });
  it('saying it twice records it once', async () => {
    const m = build({ repeated: true });
    expect(await m.send()).toEqual({ status: 200, body: { id: BILL, repeated: true } });
    expect(m.written).toEqual([]);
  });
  it('refuses a month already paid, over or too far', async () => {
    const m = build();
    for (const from_month of ['2027-01', '2026-12', '2029-01']) expect((await m.send({ from_month })).status).toBe(409);
    expect(m.written).toEqual([]);
  });
  it('refuses wrong fields, an owner in the body, an unknown bill and who has no session', async () => {
    const m = build();
    for (const body of [{ amount_text: '0' }, { amount_text: 'uns 300' }, { due_day: 32 }, { description: ' ' }, { from_month: '2027-13' }, { user_id: BILL }]) {
      expect((await m.send(body)).status).toBe(422);
    }
    expect((await m.send({ id: KEY })).status).toBe(404);
    expect((await m.send({}, 'Bearer x')).status).toBe(401);
    expect(m.written).toEqual([]);
  });
});
