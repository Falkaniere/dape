import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { ConnectionDb } from '@/server/adapters/db/connection';
import { ExecutorTransactionalPostgres, sqlOf } from '@/server/adapters/db/with-user-transaction';

const A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const claims = (sub: string) => ({ sub, role: 'authenticated' as const });

let admin: ConnectionDb;
let executor: ExecutorTransactionalPostgres;

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TEST'] as string;
  admin = createConnection(url, 2);
  executor = new ExecutorTransactionalPostgres(createConnection(url, 10));
  await admin`insert into auth.users (id, email) values (${A}, 'a@test.dev'), (${B}, 'b@test.dev') on conflict do nothing`;
  await admin`insert into app.accounts (user_id, name, type) values (${A}, 'Conta de A', 'checking'), (${B}, 'Conta de B', 'checking')`;
  await admin`update app.preferences set limit_ai_monthly_microusd = 1000 where user_id = ${A}`;
});

afterAll(async () => {
  await admin.end();
});

describe('withUserTransaction (integration)', () => {
  it('with A\'s claims, select only returns A\'s data (RLS holds in the transaction)', async () => {
    const names = await executor.withUserTransaction(claims(A), async (tx) => {
      const lines = await sqlOf(tx)<{ name: string }[]>`select name from app.accounts order by name`;
      return lines.map((l) => l.name);
    });
    expect(names).toEqual(['Conta de A']);
  });

  it('the role is authenticated: DELETE is denied even for the user\'s own data', async () => {
    await expect(
      executor.withUserTransaction(claims(A), async (tx) => sqlOf(tx)`delete from app.accounts`),
    ).rejects.toThrow(/permission denied/);
  });

  it('the claims do not leak into the next transaction of the same connection', async () => {
    await executor.withUserTransaction(claims(A), async (tx) => sqlOf(tx)`select 1`);
    const [{ uid }] = (await admin`select auth.uid() as uid`) as unknown as [{ uid: string | null }];
    expect(uid).toBeNull();
  });

  it('two write transactions of the same user serialize (the second waits)', async () => {
    let secondStart = 0;
    let firstEnd = 0;
    const first = executor.withUserTransaction(
      claims(A),
      async (tx) => {
        await sqlOf(tx)`select pg_sleep(0.4)`;
        firstEnd = Date.now();
      },
      { write: true },
    );
    await new Promise((r) => setTimeout(r, 100));
    const second = executor.withUserTransaction(
      claims(A),
      async () => {
        secondStart = Date.now();
      },
      { write: true },
    );
    await Promise.all([first, second]);
    expect(secondStart).toBeGreaterThanOrEqual(firstEnd - 5);
  });

  it('writes of different users do NOT block each other', async () => {
    const t0 = Date.now();
    await Promise.all([
      executor.withUserTransaction(claims(A), async (tx) => sqlOf(tx)`select pg_sleep(0.4)`, { write: true }),
      executor.withUserTransaction(claims(B), async (tx) => sqlOf(tx)`select pg_sleep(0.4)`, { write: true }),
    ]);
    expect(Date.now() - t0).toBeLessThan(750);
  });

  it('concurrent reserve_cost_ai on two connections: only one passes when both together exceed the limit', async () => {
    const reserve = () =>
      executor.withUserTransaction(claims(A), async (tx) => {
        const [line] = await sqlOf(tx)<{ ok: boolean }[]>`select app.reserve_cost_ai('2027-02-10', 600) as ok`;
        await sqlOf(tx)`select pg_sleep(0.2)`;
        return line?.ok;
      });
    const results = await Promise.all([reserve(), reserve()]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const [{ reserved }] = (await admin`select reserved_microusd::int as reserved from app.usage_ai_monthly where user_id = ${A} and month = '2027-02-01'`) as unknown as [{ reserved: number }];
    expect(reserved).toBe(600);
  });

  it('claims with an invalid sub never reach the database', async () => {
    await expect(executor.withUserTransaction({ sub: "x'--", role: 'authenticated' }, async () => 1)).rejects.toThrow(/invalid/);
  });
});
