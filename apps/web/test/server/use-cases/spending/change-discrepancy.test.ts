import { describe, expect, it } from 'vitest';
import { changeDiscrepancy } from '@/server/use-cases/spending/change-discrepancy';
import type { Tx } from '@/server/ports/db-transaction-executor';

const ID = 'd0000000-0000-4000-8000-000000000001';
const good = { authorization: 'Bearer bom', cookies: {} };

function build(found = true) {
  const changed: unknown[] = [];
  const events: string[] = [];
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (t: Tx) => Promise<unknown>) => fn({} as Tx) },
    verifier: { verify: async (t: string) => { if (t !== 'bom') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' }; } },
    discrepancies: { setStatus: async (_t: Tx, id: string, status: string) => { changed.push([id, status]); return found; } },
    operation: { recordEvent: async (_t: Tx, action: string, entity: string, id: string) => void events.push(`${action} ${entity} ${id}`) },
  } as unknown as Parameters<typeof changeDiscrepancy>[0];
  return { change: (body: unknown, discrepancyId = ID, credentials: { authorization: string | null; cookies: Record<string, string> } = good) => changeDiscrepancy(dep, { discrepancyId, body, credentials }), changed, events };
}

describe('changeDiscrepancy', () => {
  it('without a session → 401', async () => {
    expect((await build().change({ status: 'resolved' }, ID, { authorization: null, cookies: {} })).status).toBe(401);
  });
  it('is solved and can come back', async () => {
    const m = build();
    expect(await m.change({ status: 'resolved' })).toEqual({ status: 200, body: { id: ID, status: 'resolved' } });
    await m.change({ status: 'pending' });
    expect(m.changed).toEqual([[ID, 'resolved'], [ID, 'pending']]);
    expect(m.events).toEqual([`update discrepancy ${ID}`, `update discrepancy ${ID}`]);
  });
  it('one that is not theirs → 404, without an event', async () => {
    const m = build(false);
    expect((await m.change({ status: 'resolved' })).status).toBe(404);
    expect(m.events).toEqual([]);
    expect((await build().change({ status: 'resolved' }, 'x')).status).toBe(404);
  });
  it.each([[{ status: 'deleted' }], [{ status: 'resolved', amount: 1 }], [null]])('%j → 422: the amount can never be sent', async (body) => {
    const m = build();
    expect((await m.change(body)).status).toBe(422);
    expect(m.changed).toEqual([]);
  });
});
