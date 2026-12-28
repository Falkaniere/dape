import { describe, expect, it } from 'vitest';
import { saveCategoryCeiling } from '@/server/use-cases/spending/save-category-ceiling';
import type { Tx } from '@/server/ports/db-transaction-executor';

const good = { authorization: 'Bearer bom', cookies: {} };

function build() {
  const saved: unknown[] = [];
  const events: string[] = [];
  const dep: Parameters<typeof saveCategoryCeiling>[0] = {
    executor: { withUserDbTransaction: async (_c, fn) => fn({} as Tx) },
    verifier: { verify: async (t) => { if (t !== 'bom') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
    ceilings: { load: async () => [], save: async (_t, x) => void saved.push(x) },
    operation: { findIdempotency: async () => null, recordIdempotency: async () => undefined, recordEvent: async (_t, action, entity) => void events.push(`${action} ${entity}`) },
    ids: () => 'new',
  };
  return { save: (body: unknown, credentials: Parameters<typeof saveCategoryCeiling>[1]['credentials'] = good) => saveCategoryCeiling(dep, { body, credentials }), saved, events };
}

describe('saveCategoryCeiling', () => {
  it('without a session → 401', async () => {
    expect((await build().save({}, { authorization: null, cookies: {} })).status).toBe(401);
  });
  it('reads the amount through the core and stores the category that already exists', async () => {
    const m = build();
    expect(await m.save({ category: 'comer fora', amount_text: '450' })).toEqual({ status: 200, body: { category: 'restaurantes' } });
    expect(m.saved).toEqual([{ category: 'restaurantes', amount: 45000, newId: 'new' }]);
    expect(m.events).toEqual(['update category_ceiling']);
  });
  it('null removes the ceiling and keeps the category', async () => {
    const m = build();
    await m.save({ category: 'Viagem', amount_text: null });
    expect(m.saved).toEqual([{ category: 'Viagem', amount: null, newId: 'new' }]);
  });
  it.each([
    [{ category: 'mercado', amount_text: 'uns 80' }, 'amount_text'], [{ category: 'mercado', amount_text: '0' }, 'amount_text'],
    [{ category: ' ', amount_text: '10' }, 'category'], [{ category: 'mercado', amount_text: '10', user_id: 'x' }, 'user_id'], [null, 'body'],
  ])('%j → 422 and nothing is stored', async (body, field) => {
    const m = build();
    expect(await m.save(body)).toMatchObject({ status: 422, body: { error: { field } } });
    expect(m.saved).toEqual([]);
  });
});
