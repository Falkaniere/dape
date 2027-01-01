import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { WaitlistRepositorySql } from '@/server/adapters/db/waitlist-repository-sql';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';

const ADMIN = 'ad100000-0000-4000-8000-000000000001';
const OTHER = 'ad100000-0000-4000-8000-000000000002';
const claims = (sub: string) => ({ sub, role: 'authenticated' as const });
const repo = new WaitlistRepositorySql();
let admin: DbConnection;
let connection: DbConnection;
let executor: PostgresDbTransactionExecutor;

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 1);
  connection = createConnection(url, 3);
  executor = new PostgresDbTransactionExecutor(connection);
  await admin`insert into auth.users (id, email) values (${ADMIN}, 'admin-int@test.dev'), (${OTHER}, 'other-int@test.dev')`;
  await admin`insert into app.admins values (${ADMIN})`;
});
// The other files of this database create users.
afterEach(async () => void (await admin`update app.signup_settings set invite_only = false`));
afterAll(async () => {
  await admin`delete from auth.users where id in (${ADMIN}, ${OTHER})`;
  await Promise.all([admin.end(), connection.end()]);
});

it('a visitor reads the switch and joins; only the admin sees, invites and removes', async () => {
  expect(await executor.withVisitorDbTransaction((tx) => repo.isInviteOnly(tx))).toBe(false);
  await executor.withVisitorDbTransaction((tx) => repo.join(tx, 'fila-int@test.dev'));
  expect(await executor.withUserDbTransaction(claims(OTHER), (tx) => repo.isAdmin(tx))).toBe(false);
  await expect(executor.withUserDbTransaction(claims(OTHER), (tx) => repo.list(tx))).rejects.toThrow('admin only');
  await executor.withUserDbTransaction(claims(ADMIN), async (tx) => {
    expect(await repo.isAdmin(tx)).toBe(true);
    await repo.invite(tx, 'fila-int@test.dev');
    expect(await repo.list(tx)).toEqual([{ email: 'fila-int@test.dev', joinedAt: expect.stringMatching(/Z$/) as string, invitedAt: expect.stringMatching(/Z$/) as string }]);
    await repo.remove(tx, 'fila-int@test.dev');
    expect(await repo.list(tx)).toEqual([]);
  });
});
