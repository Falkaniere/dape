import { describe, expect, it } from 'vitest';
import { mapSavePreferences } from '@/server/use-cases/map-save-preferences';
import type { PreferencesDependencies } from '@/server/use-cases/map-save-preferences';
import type { Preferences } from '@/server/ports/repository-preferences';
import type { Tx } from '@/server/ports/executor-transactional';

const Key = '01890000-0000-7000-8000-000000000001';
const good = { authorization: 'Bearer good', cookies: {} };

function build() {
  const saved: Partial<Preferences>[] = [];
  const idem = new Set<string>();
  const dep: PreferencesDependencies = {
    executor: { withUserTransaction: async (_c, fn) => fn({} as Tx) },
    verifier: { verify: async (t) => { if (t !== 'good') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
    preferences: { load: async () => { throw new Error('not used'); }, save: async (_t, a) => void saved.push(a) },
    operation: {
      findIdempotency: async (_t, k) => (idem.has(k) ? { status: 200, resourceId: null } : null),
      recordIdempotency: async (_t, k) => void idem.add(k), recordEvent: async () => undefined,
    },
  };
  return { dep, saved };
}

describe('mapSavePreferences', () => {
  it('without a session → 401', async () => {
    expect((await mapSavePreferences(build().dep, { body: {}, credentials: { authorization: null, cookies: {} } })).status).toBe(401);
  });
  it('reads the daily spending in cents through the core and saves only what came', async () => {
    const m = build();
    const r = await mapSavePreferences(m.dep, { body: { idempotency_key: Key, spending_daily_text: '50', strategy_surplus: 'manual_order' }, credentials: good });
    expect(r.status).toBe(200);
    expect(m.saved).toEqual([{ spendingDaily: 5000, strategySurplus: 'manual_order' }]);
  });
  it('zero spending and a target date (or null)', async () => {
    const m = build();
    await mapSavePreferences(m.dep, { body: { idempotency_key: Key, spending_daily_text: '0', date_target: '2027-05-01' }, credentials: good });
    expect(m.saved[0]).toEqual({ spendingDaily: 0, dateTarget: '2027-05-01' });
  });
  it('valor impreciso → 422; data inexistente → 422; user_id → 422', async () => {
    const m = build();
    expect((await mapSavePreferences(m.dep, { body: { idempotency_key: Key, spending_daily_text: 'uns 50' }, credentials: good })).status).toBe(422);
    expect((await mapSavePreferences(m.dep, { body: { idempotency_key: Key, date_target: '2027-02-30' }, credentials: good })).status).toBe(422);
    expect((await mapSavePreferences(m.dep, { body: { idempotency_key: Key, user_id: 'x' }, credentials: good })).status).toBe(422);
    expect(m.saved).toEqual([]);
  });
  it('the same key twice writes once', async () => {
    const m = build();
    const body = { idempotency_key: Key, spending_daily_text: '50' };
    await mapSavePreferences(m.dep, { body, credentials: good });
    expect((await mapSavePreferences(m.dep, { body, credentials: good })).body).toEqual({ repeated: true });
    expect(m.saved).toHaveLength(1);
  });
});
