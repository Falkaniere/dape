import { describe, expect, it } from 'vitest';
import { saveMapPreferences } from '@/server/use-cases/save-map-preferences';
import type { PreferencesDependencies } from '@/server/use-cases/save-map-preferences';
import type { Preferences } from '@/server/ports/preferences-repository';
import type { Tx } from '@/server/ports/db-transaction-executor';

const KEY = '01890000-0000-7000-8000-000000000001';
const good = { authorization: 'Bearer bom', cookies: {} };

function build() {
  const saved: Partial<Preferences>[] = [];
  const idem = new Set<string>();
  const dep: PreferencesDependencies = {
    executor: { withUserDbTransaction: async (_c, fn) => fn({} as Tx) },
    verifier: { verify: async (t) => { if (t !== 'bom') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
    preferences: { load: async () => { throw new Error('não usado'); }, save: async (_t, a) => void saved.push(a) },
    operation: {
      findIdempotency: async (_t, k) => (idem.has(k) ? { status: 200, resourceId: null } : null),
      recordIdempotency: async (_t, k) => void idem.add(k), recordEvent: async () => undefined,
    },
  };
  return { dep, saved };
}

describe('saveMapPreferences', () => {
  it('without a session → 401', async () => {
    expect((await saveMapPreferences(build().dep, { body: {}, credentials: { authorization: null, cookies: {} } })).status).toBe(401);
  });
  it('reads the daily spending in cents through the core and saves only what came', async () => {
    const m = build();
    const r = await saveMapPreferences(m.dep, { body: { idempotency_key: KEY, daily_spending_text: '50', surplus_strategy: 'manual_order' }, credentials: good });
    expect(r.status).toBe(200);
    expect(m.saved).toEqual([{ dailySpending: 5000, surplusStrategy: 'manual_order' }]);
  });
  it('zero spending and target date (or null)', async () => {
    const m = build();
    await saveMapPreferences(m.dep, { body: { idempotency_key: KEY, daily_spending_text: '0', target_date: '2027-05-01' }, credentials: good });
    expect(m.saved[0]).toEqual({ dailySpending: 0, targetDate: '2027-05-01' });
  });
  it('valor impreciso → 422; data inexistente → 422; user_id → 422', async () => {
    const m = build();
    expect((await saveMapPreferences(m.dep, { body: { idempotency_key: KEY, daily_spending_text: 'uns 50' }, credentials: good })).status).toBe(422);
    expect((await saveMapPreferences(m.dep, { body: { idempotency_key: KEY, target_date: '2027-02-30' }, credentials: good })).status).toBe(422);
    expect((await saveMapPreferences(m.dep, { body: { idempotency_key: KEY, user_id: 'x' }, credentials: good })).status).toBe(422);
    expect(m.saved).toEqual([]);
  });
  it('the same key twice writes once', async () => {
    const m = build();
    const body = { idempotency_key: KEY, daily_spending_text: '50' };
    await saveMapPreferences(m.dep, { body, credentials: good });
    expect((await saveMapPreferences(m.dep, { body, credentials: good })).body).toEqual({ repeated: true });
    expect(m.saved).toHaveLength(1);
  });
});
