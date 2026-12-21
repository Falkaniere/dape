import { describe, expect, it } from 'vitest';
import { cents, civilDate } from '@dape/core';
import { handleMap } from '@/server/use-cases/map-handler';
import type { MapHandlerDependencies } from '@/server/use-cases/map-handler';
import type { Tx } from '@/server/ports/db-transaction-executor';

const good = { authorization: 'Bearer bom', cookies: {} };
const dep = (): MapHandlerDependencies => ({
  executor: { withUserDbTransaction: async (_c, fn) => fn({} as Tx) },
  verifier: { verify: async (t) => { if (t !== 'bom') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' as const }; } },
  snapshot: {
    dataVersion: async () => 7,
    load: async () => ({ dataVersion: 7, snapshot: { accounts: [], cards: [], reportedBalances: [], statements: [], transactions: [], installments: [], bills: [], incomes: [], receivables: [], debts: [] } }),
  },
  preferences: { load: async () => ({ surplusStrategy: 'avalanche', dailySpending: cents(0), targetDate: null }), save: async () => undefined },
  clock: { today: () => civilDate('2027-01-05'), now: () => new Date() },
});
const q = (s = '') => new URLSearchParams(s);

describe('handleMap', () => {
  it('without a session → 401', async () => {
    expect((await handleMap(dep(), { query: q(), credentials: { authorization: null, cookies: {} }, ifNoneMatch: null })).status).toBe(401);
  });
  it('200 with ETag; the same ETag in If-None-Match → 304 with no body', async () => {
    const a = await handleMap(dep(), { query: q('dailySpending=5000'), credentials: good, ifNoneMatch: null });
    expect(a.status).toBe(200);
    expect(a.etag).toBeDefined();
    const b = await handleMap(dep(), { query: q('dailySpending=5000'), credentials: good, ifNoneMatch: a.etag ?? null });
    expect(b).toEqual({ status: 304, body: null, etag: a.etag });
  });
  it('invalid parameters → 422', async () => {
    expect((await handleMap(dep(), { query: q('dailySpending=abc'), credentials: good, ifNoneMatch: null })).status).toBe(422);
    expect((await handleMap(dep(), { query: q('mode=date&target=2027-13'), credentials: good, ifNoneMatch: null })).status).toBe(422);
    expect((await handleMap(dep(), { query: q('dailySpending=-5'), credentials: good, ifNoneMatch: null })).status).toBe(422);
  });
});
