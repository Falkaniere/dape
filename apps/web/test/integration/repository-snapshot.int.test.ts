import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cents, project } from '@dape/core';
import type { Projection } from '@dape/core';
import { createConnection } from '@/server/adapters/db/connection';
import type { ConnectionDb } from '@/server/adapters/db/connection';
import { ExecutorTransactionalPostgres } from '@/server/adapters/db/with-user-transaction';
import { RepositorySnapshotDrizzle } from '@/server/adapters/db/repository-snapshot-drizzle';

const A = 'a2222222-2222-2222-2222-222222222222';
const B = 'b2222222-2222-2222-2222-222222222222';
const CC = 'c2222222-0000-0000-0000-000000000001';
const Loan = 'f2222222-0000-0000-0000-000000000001';
const claims = (sub: string) => ({ sub, role: 'authenticated' as const });

let admin: ConnectionDb;
let executor: ExecutorTransactionalPostgres;
const repo = new RepositorySnapshotDrizzle();
const load = (sub: string) => executor.withUserTransaction(claims(sub), (tx) => repo.load(tx));

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TEST'] as string;
  admin = createConnection(url, 2);
  executor = new ExecutorTransactionalPostgres(createConnection(url, 5));
  await admin`insert into auth.users (id, email) values (${A}, 'a@test.dev'), (${B}, 'b@test.dev')`;

  // Synthetic golden 01 (boleto loan) for user A, via SQL.
  await admin`insert into app.accounts (id, user_id, name, type) values (${CC}, ${A}, 'Conta corrente', 'checking')`;
  await admin`insert into app.balances_provided (user_id, account_id, date, value_cents) values (${A}, ${CC}, '2026-12-31', 50000)`;
  await admin`insert into app.incomes (user_id, type, value_cents, day, start_date, account_id) values (${A}, 'fixed', 520000, 5, '2027-01-01', ${CC})`;
  for (const [description, value, day] of [['Aluguel', 140000, 5], ['Luz e condomínio', 31000, 18], ['Internet', 10000, 21], ['Escola', 64000, 28]] as const) {
    await admin`insert into app.commitments (user_id, description, value_cents, recurrence, day_due_date, start_date) values (${A}, ${description}, ${value}, 'monthly', ${day}, '2027-01-01')`;
  }
  await admin`insert into app.entries (id, user_id, type, value_cents, value_total_cents, date, account_id, installments)
              values (${Loan}, ${A}, 'expense', 279000, 279000, '2027-01-01', ${CC}, 9)`;
  // A single statement: the sum of the installments is checked at commit (deferred constraint trigger).
  const lines = Array.from({ length: 9 }, (_, k) => ({
    user_id: A, entry_id: Loan, number: k + 1, total: 9, value_cents: 31000,
    due_at: `2027-0${k + 1}-10`, period: `2027-0${k + 1}-01`,
  }));
  await admin`insert into app.installments ${admin(lines)}`;
  // User B\'s data, which can never show up for A.
  await admin`insert into app.accounts (user_id, name, type) values (${B}, 'Conta de B', 'checking')`;
});

afterAll(async () => {
  await admin.end();
});

function complete(p: Projection) {
  if (p.type !== 'complete') throw new Error('incomplete');
  return p;
}

describe('RepositorySnapshotDrizzle (integration)', () => {
  it('loading golden 01 and running project reproduces the expected (cash, position and exit month)', async () => {
    const { snapshot } = await load(A);
    const p = complete(project(snapshot, '2027-01-01' as never, { spendingDaily: cents(5000), strategySurplus: 'avalanche' }));
    expect(p.steps[0]).toMatchObject({ period: '2027-01', cashEndMonth: 139000, positionEndMonth: -109000 });
    expect(p.steps[1]).toMatchObject({ period: '2027-02', cashEndMonth: 243000, positionEndMonth: 26000 });
    expect(p.exitMonth).toBe('2027-02');
  });

  it('only brings the transaction user\'s data', async () => {
    const { snapshot } = await load(A);
    expect(snapshot.accounts.map((c) => c.name)).toEqual(['Conta corrente']);
    const b = await load(B);
    expect(b.snapshot.accounts.map((c) => c.name)).toEqual(['Conta de B']);
    expect(b.snapshot.entries).toEqual([]);
  });

  it('converts bigint to Cents and maps the entry fields', async () => {
    const { snapshot } = await load(A);
    expect(snapshot.entries).toHaveLength(1);
    expect(snapshot.entries[0]).toMatchObject({ id: Loan, type: 'expense', value: 279000, nInstallments: 9, date: '2027-01-01' });
    expect(snapshot.installments).toHaveLength(9);
    expect(snapshot.installments[0]).toMatchObject({ number: 1, total: 9, value: 31000, dueAt: '2027-01-10', period: '2027-01' });
  });

  it('an undone entry (and its installments) leaves the snapshot, and version_data goes up', async () => {
    const before = await load(A);
    await admin`update app.entries set undone_at = now() where id = ${Loan}`;
    const after = await load(A);
    expect(after.snapshot.entries).toEqual([]);
    expect(after.snapshot.installments).toEqual([]);
    expect(after.versionData).toBeGreaterThan(before.versionData);
    await admin`update app.entries set undone_at = null where id = ${Loan}`;
  });

  it('an archived account does not enter the snapshot', async () => {
    await admin`update app.accounts set archived_at = now() where id = ${CC}`;
    expect((await load(A)).snapshot.accounts).toEqual([]);
    await admin`update app.accounts set archived_at = null where id = ${CC}`;
  });
});
