import { describe, expect, it } from 'vitest';
import { handleConsent } from '@/server/use-cases/ai/handle-consent';
import type { ConsentDependencies } from '@/server/use-cases/ai/handle-consent';
import type { Tx } from '@/server/ports/executor-transactional';

const good = { authorization: 'Bearer good', cookies: {} };
function build(current = false) {
  const events: string[] = [];
  const records: string[] = [];
  const dep: ConsentDependencies = {
    executor: { withUserTransaction: async (_c, fn) => fn({} as Tx) },
    verifier: { verify: async (t) => { if (t !== 'good') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
    usage: {
      consentCurrent: async () => current, acceptConsent: async (_t, v) => void records.push(`aceitar ${v}`),
      revokeConsent: async () => void records.push('revoke'), reserve: async () => true, fix: async () => undefined,
    },
    operation: { findIdempotency: async () => null, recordIdempotency: async () => undefined, recordEvent: async (_t, a) => void events.push(a) },
  };
  return { dep, events, records };
}

describe('handleConsent', () => {
  it('without a session → 401', async () => {
    expect((await handleConsent(build().dep, { method: 'POST', body: { version: 'v1' }, credentials: { authorization: null, cookies: {} } })).status).toBe(401);
  });
  it('accepts the current terms version and records the event', async () => {
    const m = build();
    expect((await handleConsent(m.dep, { method: 'POST', body: { version: 'v1' }, credentials: good })).status).toBe(200);
    expect(m.records).toEqual(['aceitar v1']);
    expect(m.events).toEqual(['accept']);
  });
  it('already accepted: does not duplicate', async () => {
    const m = build(true);
    await handleConsent(m.dep, { method: 'POST', body: { version: 'v1' }, credentials: good });
    expect(m.records).toEqual([]);
  });
  it('an old version or a strange body → 422', async () => {
    expect((await handleConsent(build().dep, { method: 'POST', body: { version: 'v0' }, credentials: good })).status).toBe(422);
    expect((await handleConsent(build().dep, { method: 'POST', body: { version: 'v1', user_id: 'x' }, credentials: good })).status).toBe(422);
  });
  it('DELETE retira o aceite', async () => {
    const m = build(true);
    expect((await handleConsent(m.dep, { method: 'DELETE', body: null, credentials: good })).status).toBe(200);
    expect(m.records).toEqual(['revoke']);
    expect(m.events).toEqual(['revoke']);
  });
});
