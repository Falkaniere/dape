import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cents, project } from '@dape/core';
import type { Projection } from '@dape/core';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';

const A = 'a2222222-2222-2222-2222-222222222222';
const B = 'b2222222-2222-2222-2222-222222222222';
const CC = 'c2222222-0000-0000-0000-000000000001';
const LOAN = 'f2222222-0000-0000-0000-000000000001';
const claims = (sub: string) => ({ sub, role: 'authenticated' as const });

let admin: DbConnection;
let executor: PostgresDbTransactionExecutor;
const repo = new SnapshotRepositoryDrizzle();
const load = (sub: string) => executor.withUserDbTransaction(claims(sub), (tx) => repo.load(tx));

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  executor = new PostgresDbTransactionExecutor(createConnection(url, 5));
  await admin`insert into auth.users (id, email) values (${A}, 'a@test.dev'), (${B}, 'b@test.dev')`;

  // Synthetic golden 01 (bank-slip loan) for user A, via SQL.
  await admin`insert into app.accounts (id, user_id, name, type) values (${CC}, ${A}, 'Conta corrente', 'checking')`;
  await admin`insert into app.reported_balances (user_id, account_id, date, amount_cents) values (${A}, ${CC}, '2026-12-31', 50000)`;
  await admin`insert into app.incomes (user_id, type, amount_cents, day, start_date, account_id) values (${A}, 'fixed', 520000, 5, '2027-01-01', ${CC})`;
  for (const [description, amount, day] of [['Aluguel', 140000, 5], ['Luz e condomínio', 31000, 18], ['Internet', 10000, 21], ['Escola', 64000, 28]] as const) {
    await admin`insert into app.bills (user_id, description, amount_cents, recurrence, due_day, start_date) values (${A}, ${description}, ${amount}, 'monthly', ${day}, '2027-01-01')`;
  }
  await admin`insert into app.transactions (id, user_id, type, amount_cents, total_amount_cents, date, account_id, installments)
              values (${LOAN}, ${A}, 'expense', 279000, 279000, '2027-01-01', ${CC}, 9)`;
  // A single statement: the sum of the installments is checked at commit (deferred constraint trigger).
  const lines = Array.from({ length: 9 }, (_, k) => ({
    user_id: A, transaction_id: LOAN, number: k + 1, total: 9, amount_cents: 31000,
    due_at: `2027-0${k + 1}-10`, reference_month: `2027-0${k + 1}-01`,
  }));
  await admin`insert into app.installments ${admin(lines)}`;
  // User B's data, which must never show up for A.
  await admin`insert into app.accounts (user_id, name, type) values (${B}, 'Conta de B', 'checking')`;
});

afterAll(async () => {
  await admin.end();
});

function complete(p: Projection) {
  if (p.type !== 'complete') throw new Error('incomplete');
  return p;
}

describe('SnapshotRepositoryDrizzle (integration)', () => {
  it('loading golden 01 and running project reproduces the expected (cash, position and exit month)', async () => {
    const { snapshot } = await load(A);
    const p = complete(project(snapshot, '2027-01-01' as never, { dailySpending: cents(5000), surplusStrategy: 'avalanche' }));
    expect(p.steps[0]).toMatchObject({ referenceMonth: '2027-01', monthEndCash: 139000, monthEndPosition: -109000 });
    expect(p.steps[1]).toMatchObject({ referenceMonth: '2027-02', monthEndCash: 243000, monthEndPosition: 26000 });
    expect(p.exitMonth).toBe('2027-02');
  });

  it('brings only the transaction user\'s data', async () => {
    const { snapshot } = await load(A);
    expect(snapshot.accounts.map((c) => c.name)).toEqual(['Conta corrente']);
    const b = await load(B);
    expect(b.snapshot.accounts.map((c) => c.name)).toEqual(['Conta de B']);
    expect(b.snapshot.transactions).toEqual([]);
  });

  it('converts bigint into Cents and maps the transaction fields', async () => {
    const { snapshot } = await load(A);
    expect(snapshot.transactions).toHaveLength(1);
    expect(snapshot.transactions[0]).toMatchObject({ id: LOAN, type: 'expense', amount: 279000, nInstallments: 9, date: '2027-01-01' });
    expect(snapshot.installments).toHaveLength(9);
    expect(snapshot.installments[0]).toMatchObject({ number: 1, total: 9, amount: 31000, dueAt: '2027-01-10', referenceMonth: '2027-01' });
  });

  it('an undone transaction (and its installments) leaves the snapshot, and data_version goes up', async () => {
    const before = await load(A);
    await admin`update app.transactions set undone_at = now() where id = ${LOAN}`;
    const after = await load(A);
    expect(after.snapshot.transactions).toEqual([]);
    expect(after.snapshot.installments).toEqual([]);
    expect(after.dataVersion).toBeGreaterThan(before.dataVersion);
    await admin`update app.transactions set undone_at = null where id = ${LOAN}`;
  });

  it('a lower balance reported later on the same day corrects the first', async () => {
    const insert = (amount: number) => admin`insert into app.reported_balances (user_id, account_id, date, amount_cents) values (${A}, ${CC}, '2027-01-02', ${amount})`;
    await insert(900000);
    await insert(90000);
    const { snapshot } = await load(A);
    expect(snapshot.reportedBalances.filter((b) => b.date === '2027-01-02').map((b) => b.amount)).toEqual([90000]);
    await admin`delete from app.reported_balances where user_id = ${A} and date = '2027-01-02'`;
  });

  it('an archived account does not enter the snapshot', async () => {
    await admin`update app.accounts set archived_at = now() where id = ${CC}`;
    expect((await load(A)).snapshot.accounts).toEqual([]);
    await admin`update app.accounts set archived_at = null where id = ${CC}`;
  });

  it('brings the category, the person a purchase belongs to and the archived cards', async () => {
    const [card, purchase, own, person] = ['d2222222-0000-0000-0000-000000000001', 'f2222222-0000-0000-0000-000000000002', 'f2222222-0000-0000-0000-000000000003', 'e2222222-0000-0000-0000-000000000001'];
    await admin`insert into app.cards (id, user_id, name, closing_day, due_day, payment_account_id, archived_at) values (${card}, ${A}, 'Visa', 25, 5, ${CC}, now())`;
    await admin`insert into app.counterparts (id, user_id, nickname) values (${person}, ${A}, 'Irmão')`;
    for (const [id, category] of [[purchase, 'mercado'], [own, null]] as const) {
      await admin`insert into app.transactions (id, user_id, type, amount_cents, total_amount_cents, date, card_id, category) values (${id}, ${A}, 'expense', 24000, 24000, '2027-01-06', ${card}, ${category})`;
    }
    await admin`insert into app.receivables (user_id, counterpart_id, transaction_id) values (${A}, ${person}, ${purchase})`;

    const { snapshot } = await load(A);
    const read = (id: string) => snapshot.transactions.find((t) => t.id === id);
    expect(read(purchase)).toMatchObject({ category: 'mercado', counterpart: 'Irmão' });
    expect(read(own)).toMatchObject({ category: null, counterpart: null });
    expect(snapshot.cards).toMatchObject([{ id: card, archived: true }]);
  });
});
