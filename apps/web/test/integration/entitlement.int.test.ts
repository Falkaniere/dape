import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { EntitlementRepositorySql } from '@/server/adapters/db/entitlement-repository-sql';

const A = 'e7777777-7777-4777-8777-777777777777';
const DOCUMENTS = ['e7777777-0000-4000-8000-000000000001', 'e7777777-0000-4000-8000-000000000002'] as const;
const plan = new EntitlementRepositorySql();
let admin: DbConnection;
let executor: PostgresDbTransactionExecutor;
const run = <T>(fn: Parameters<typeof executor.withUserDbTransaction<T>>[1]) => executor.withUserDbTransaction({ sub: A, role: 'authenticated' }, fn, { write: true });

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  executor = new PostgresDbTransactionExecutor(createConnection(url, 4));
  await admin`insert into auth.users (id, email) values (${A}, 'e7@test.dev')`;
  for (const [i, id] of DOCUMENTS.entries()) {
    await admin`insert into app.documents (id, user_id, path, mime, bytes, sha256) values (${id}, ${A}, 'e7/x', 'application/pdf', 1, ${String(i + 1).repeat(64)})`;
  }
});
afterAll(async () => {
  await admin.end();
});

describe('entitlement (integration)', () => {
  it('a new user is on the trial, with the basic limits', async () => {
    const e = await run((tx) => plan.current(tx));
    expect(e).toMatchObject({ access: 'trial', plan: 'basic', status: 'trialing', documentsUsed: 0, documentsLimit: 20, aiLimitMicrousd: 1_000_000, multiMonth: false });
    expect(e.trialEndsAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('reserves, consumes and releases document slots', async () => {
    expect(await run((tx) => plan.reserveDocument(tx, DOCUMENTS[0]))).toBe('ok');
    await run((tx) => plan.consumeDocument(tx, DOCUMENTS[0]));
    expect(await run((tx) => plan.reserveDocument(tx, DOCUMENTS[0]))).toBe('already_read');
    expect(await run((tx) => plan.reserveDocument(tx, DOCUMENTS[1]))).toBe('ok');
    await run((tx) => plan.releaseDocument(tx, DOCUMENTS[1]));
    expect((await run((tx) => plan.current(tx))).documentsUsed).toBe(1);
  });

  it('two readings at once cannot take the last slot', async () => {
    await admin`delete from app.document_usage where user_id = ${A}`;
    const filler = Array.from({ length: 19 }, (_, i) => `e7777777-1111-4000-8000-${String(i).padStart(12, '0')}`);
    for (const [i, id] of filler.entries()) {
      await admin`insert into app.documents (id, user_id, path, mime, bytes, sha256) values (${id}, ${A}, 'e7/y', 'application/pdf', 1, ${String(i).padStart(64, 'a')})`;
      await run((tx) => plan.reserveDocument(tx, id));
    }
    const results = await Promise.all(DOCUMENTS.map((id) => run((tx) => plan.reserveDocument(tx, id))));
    expect(results.sort()).toEqual(['limit_reached', 'ok']);
  });

  it('the AI cap is the plan\'s', async () => {
    expect(await run((tx) => plan.reserveAiCost(tx, '2027-01-01', 1_000_000))).toBe(true);
    expect(await run((tx) => plan.reserveAiCost(tx, '2027-01-01', 1))).toBe(false);
  });
});
