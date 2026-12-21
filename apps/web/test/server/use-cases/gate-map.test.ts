import { describe, expect, it } from 'vitest';
import { cents, dateCivil } from '@dape/core';
import { handleMap } from '@/server/use-cases/gate-map';
import type { MapGateDependencies } from '@/server/use-cases/gate-map';
import type { Tx } from '@/server/ports/executor-transactional';

const good = { authorization: 'Bearer good', cookies: {} };
const dep = (): MapGateDependencies => ({
  executor: { withUserTransaction: async (_c, fn) => fn({} as Tx) },
  verifier: { verify: async (t) => { if (t !== 'good') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
  snapshot: {
    versionData: async () => 7,
    load: async () => ({ versionData: 7, snapshot: { accounts: [], cards: [], balancesProvided: [], invoices: [], entries: [], installments: [], commitments: [], incomes: [], receivable: [], debts: [] } }),
  },
  preferences: { load: async () => ({ strategySurplus: 'avalanche', spendingDaily: cents(0), dateTarget: null }), save: async () => undefined },
  clock: { today: () => dateCivil('2027-01-05'), now: () => new Date() },
});
const q = (s = '') => new URLSearchParams(s);

describe('handleMap', () => {
  it('without a session → 401', async () => {
    expect((await handleMap(dep(), { query: q(), credentials: { authorization: null, cookies: {} }, ifNoneMatch: null })).status).toBe(401);
  });
  it('200 with ETag; the same ETag in If-None-Match → 304 without a body', async () => {
    const a = await handleMap(dep(), { query: q('spendingDaily=5000'), credentials: good, ifNoneMatch: null });
    expect(a.status).toBe(200);
    expect(a.etag).toBeDefined();
    const b = await handleMap(dep(), { query: q('spendingDaily=5000'), credentials: good, ifNoneMatch: a.etag ?? null });
    expect(b).toEqual({ status: 304, body: null, etag: a.etag });
  });
  it('invalid parameters → 422', async () => {
    expect((await handleMap(dep(), { query: q('spendingDaily=abc'), credentials: good, ifNoneMatch: null })).status).toBe(422);
    expect((await handleMap(dep(), { query: q('mode=date&target=2027-13'), credentials: good, ifNoneMatch: null })).status).toBe(422);
    expect((await handleMap(dep(), { query: q('spendingDaily=-5'), credentials: good, ifNoneMatch: null })).status).toBe(422);
  });
});
