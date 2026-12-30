import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { AiUsageRepositorySql } from '@/server/adapters/db/ai-usage-repository-sql';
import { TERMS_VERSION, withUsageControl } from '@/server/use-cases/ai/usage-control';

const A = 'a7777777-7777-4777-8777-777777777777';
let admin: DbConnection;
let executor: PostgresDbTransactionExecutor;
const dep = { usage: new AiUsageRepositorySql(), clock: { today: () => civilDate('2027-03-17'), now: () => new Date() } };
const detail = { route: 'chat', model: 'claude-haiku-5-5', tokensInput: 1000, tokensOutput: 400, tokensCacheWrite: 0, tokensCacheRead: 2000 };
const run = <T>(fn: Parameters<typeof executor.withUserDbTransaction<T>>[1]) => executor.withUserDbTransaction({ sub: A, role: 'authenticated' }, fn, { write: true });

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  executor = new PostgresDbTransactionExecutor(createConnection(url, 3));
  await admin`insert into auth.users (id, email) values (${A}, 'a7@test.dev')`;
  await admin`update app.preferences set monthly_ai_limit_microusd = 1000 where user_id = ${A}`;
});
afterAll(async () => {
  await admin.end();
});

describe('AI consent and limit (integration)', () => {
  it('without consent it refuses and does not call the AI', async () => {
    let called = false;
    const r = await run((tx) => withUsageControl(dep, tx, 600, async () => { called = true; return { amount: 1, costRealMicrousd: 1, detail }; }, detail));
    expect(r).toEqual({ ok: false, reason: 'no_consent' });
    expect(called).toBe(false);
  });

  it('aceitar/revogar o termo muda o consentimento vigente', async () => {
    await run((tx) => dep.usage.acceptConsent(tx, TERMS_VERSION));
    expect(await run((tx) => dep.usage.currentConsent(tx, TERMS_VERSION))).toBe(true);
    expect(await run((tx) => dep.usage.currentConsent(tx, 'v0'))).toBe(false);
    await run((tx) => dep.usage.revokeConsent(tx));
    expect(await run((tx) => dep.usage.currentConsent(tx, TERMS_VERSION))).toBe(false);
    await run((tx) => dep.usage.acceptConsent(tx, TERMS_VERSION));
  });

  it('reserve 600; the second 600 exceeds the limit of 1000 (zero calls); settlement records the real cost and releases the difference', async () => {
    const r1 = await run((tx) => withUsageControl(dep, tx, 600, async () => ({ amount: 'ok', costRealMicrousd: 320, detail }), detail));
    expect(r1).toEqual({ ok: true, value: 'ok' });
    const [m] = await admin`select reserved_microusd::int as r, spending_microusd::int as g from app.ai_usage_monthly where user_id = ${A} and month = '2027-03-01'`;
    expect(m).toEqual({ r: 0, g: 320 });
    const [u] = await admin`select cost_microusd::int as c, model, tokens_cache_read as l from app.ai_usage where user_id = ${A}`;
    expect(u).toEqual({ c: 320, model: 'claude-haiku-5-5', l: 2000 });

    let called = false;
    const r2 = await run((tx) => withUsageControl(dep, tx, 800, async () => { called = true; return { amount: 1, costRealMicrousd: 1, detail }; }, detail));
    expect(r2).toEqual({ ok: false, reason: 'monthly_limit' });
    expect(called).toBe(false);
  });
});
