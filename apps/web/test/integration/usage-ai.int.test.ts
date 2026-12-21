import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dateCivil } from '@dape/core';
import { createConnection } from '@/server/adapters/db/connection';
import type { ConnectionDb } from '@/server/adapters/db/connection';
import { ExecutorTransactionalPostgres } from '@/server/adapters/db/with-user-transaction';
import { RepositoryUsageAiSql } from '@/server/adapters/db/repository-usage-ai-sql';
import { withUsageControl } from '@/server/use-cases/ai/usage-control';

const A = 'a7777777-7777-4777-8777-777777777777';
let admin: ConnectionDb;
let executor: ExecutorTransactionalPostgres;
const dep = { usage: new RepositoryUsageAiSql(), clock: { today: () => dateCivil('2027-03-17'), now: () => new Date() } };
const detail = { route: 'chat', model: 'claude-haiku-5-5', tokensInput: 1000, tokensOutput: 400, tokensCacheWrite: 0, tokensCacheReading: 2000 };
const run = <T>(fn: Parameters<typeof executor.withUserTransaction<T>>[1]) => executor.withUserTransaction({ sub: A, role: 'authenticated' }, fn, { write: true });

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TEST'] as string;
  admin = createConnection(url, 2);
  executor = new ExecutorTransactionalPostgres(createConnection(url, 3));
  await admin`insert into auth.users (id, email) values (${A}, 'a7@test.dev')`;
  await admin`update app.preferences set limit_ai_monthly_microusd = 1000 where user_id = ${A}`;
});
afterAll(async () => {
  await admin.end();
});

describe('AI consent and limit (integration)', () => {
  it('without consent it refuses and does not call the AI', async () => {
    let called = false;
    const r = await run((tx) => withUsageControl(dep, tx, 600, async () => { called = true; return { value: 1, costRealMicrousd: 1, detail }; }, detail));
    expect(r).toEqual({ ok: false, reason: 'without_consent' });
    expect(called).toBe(false);
  });

  it('aceitar/revogar o termo muda o consentimento vigente', async () => {
    await run((tx) => dep.usage.acceptConsent(tx, 'v1'));
    expect(await run((tx) => dep.usage.consentCurrent(tx, 'v1'))).toBe(true);
    expect(await run((tx) => dep.usage.consentCurrent(tx, 'v0'))).toBe(false);
    await run((tx) => dep.usage.revokeConsent(tx));
    expect(await run((tx) => dep.usage.consentCurrent(tx, 'v1'))).toBe(false);
    await run((tx) => dep.usage.acceptConsent(tx, 'v1'));
  });

  it('reserves 600; the second of 600 exceeds the 1000 limit (zero calls); the settlement records the real cost and releases the difference', async () => {
    const r1 = await run((tx) => withUsageControl(dep, tx, 600, async () => ({ value: 'ok', costRealMicrousd: 320, detail }), detail));
    expect(r1).toEqual({ ok: true, value: 'ok' });
    const [m] = await admin`select reserved_microusd::int as r, spending_microusd::int as g from app.usage_ai_monthly where user_id = ${A} and month = '2027-03-01'`;
    expect(m).toEqual({ r: 0, g: 320 });
    const [u] = await admin`select cost_microusd::int as c, model, tokens_cache_reading as l from app.usage_ai where user_id = ${A}`;
    expect(u).toEqual({ c: 320, model: 'claude-haiku-5-5', l: 2000 });

    let called = false;
    const r2 = await run((tx) => withUsageControl(dep, tx, 800, async () => { called = true; return { value: 1, costRealMicrousd: 1, detail }; }, detail));
    expect(r2).toEqual({ ok: false, reason: 'month_limit' });
    expect(called).toBe(false);
  });
});
