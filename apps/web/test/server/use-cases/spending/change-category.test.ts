import { describe, expect, it } from 'vitest';
import { changeCategory } from '@/server/use-cases/spending/change-category';
import type { Tx } from '@/server/ports/db-transaction-executor';

const ID = 'd0000000-0000-4000-8000-000000000001';
const good = { authorization: 'Bearer bom', cookies: {} };

function build(found = true) {
  const changed: unknown[] = [];
  const events: string[] = [];
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (t: Tx) => Promise<unknown>) => fn({} as Tx) },
    verifier: { verify: async (t: string) => { if (t !== 'bom') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' }; } },
    transactions: { changeCategory: async (_t: Tx, id: string, category: string) => { changed.push([id, category]); return found; } },
    operation: { recordEvent: async (_t: Tx, action: string, entity: string, id: string) => void events.push(`${action} ${entity} ${id}`) },
  } as unknown as Parameters<typeof changeCategory>[0];
  return { change: (body: unknown, transactionId = ID, credentials: { authorization: string | null; cookies: Record<string, string> } = good) => changeCategory(dep, { transactionId, body, credentials }), changed, events };
}

describe('changeCategory', () => {
  it('without a session → 401', async () => {
    expect((await build().change({ category: 'mercado' }, ID, { authorization: null, cookies: {} })).status).toBe(401);
  });
  it('changes to a fixed category or to one of the user', async () => {
    const m = build();
    expect(await m.change({ category: 'Mercado' })).toEqual({ status: 200, body: { id: ID, category: 'mercado' } });
    await m.change({ category: 'Presentes' });
    expect(m.changed).toEqual([[ID, 'mercado'], [ID, 'Presentes']]);
    expect(m.events).toEqual([`update transaction ${ID}`, `update transaction ${ID}`]);
  });
  it('a transaction that is not theirs, was undone or is not an expense → 404, without an event', async () => {
    const m = build(false);
    expect((await m.change({ category: 'mercado' })).status).toBe(404);
    expect(m.events).toEqual([]);
    expect((await build().change({ category: 'mercado' }, 'x')).status).toBe(404);
  });
  it.each([[{ category: '' }, 'category'], [{ category: null }, 'category'], [{ category: 'mercado', amount: 1 }, 'amount'], [null, 'body']])('%j → 422', async (body, field) => {
    const m = build();
    expect(await m.change(body)).toMatchObject({ status: 422, body: { error: { field } } });
    expect(m.changed).toEqual([]);
  });
});
