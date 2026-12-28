import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cents } from '@dape/core';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { CategoryCeilingsRepositoryDrizzle } from '@/server/adapters/db/category-ceilings-repository-drizzle';
import { ExportRepositorySql } from '@/server/adapters/db/export-repository-sql';
import { OperationRepositorySql } from '@/server/adapters/db/operation-repository-sql';
import { ProposalsRepositoryDrizzle } from '@/server/adapters/db/proposals-repository-drizzle';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';
import { TransactionsRepositoryDrizzle } from '@/server/adapters/db/transactions-repository-drizzle';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';
import { handleManualTransaction } from '@/server/use-cases/proposals/manual-transaction-handler';
import type { ProposalsHandlerDependencies } from '@/server/use-cases/proposals/proposals-handler';
import { changeCategory } from '@/server/use-cases/spending/change-category';
import { getSpending } from '@/server/use-cases/spending/get-spending';
import { saveCategoryCeiling } from '@/server/use-cases/spending/save-category-ceiling';

const A = 'ae666666-6666-4666-8666-666666666666';
const B = 'be666666-6666-4666-8666-666666666666';
const ACCOUNT = 'ce666666-0000-4000-8000-000000000001';
const CARD = 'ce666666-0000-4000-8000-000000000002';
const ceilings = new CategoryCeilingsRepositoryDrizzle();
const credA = { authorization: 'Bearer a', cookies: {} };
const credB = { authorization: 'Bearer b', cookies: {} };
let admin: DbConnection;
let dep: ProposalsHandlerDependencies;

const input = (over: Record<string, unknown> = {}) => ({
  idempotency_key: newId(), type: 'expense', amount_text: '84,90', description: 'Padaria', date_text: null, payment_method_id: CARD, destination_id: null,
  installments_text: null, interest_text: null, category: null, reversed_transaction_id: null, link_id: null, nickname_counterpart: null, ...over,
});
const record = async (over: Record<string, unknown> = {}) => {
  const r = await handleManualTransaction(dep, { body: input(over), credentials: credA, headerKey: null });
  expect(r.status).toBe(201);
  return (r.body as { transaction_id: string }).transaction_id;
};
const read = (sub = A) => dep.executor.withUserDbTransaction({ sub, role: 'authenticated' }, async (tx) => getSpending((await dep.snapshot.load(tx)).snapshot, await ceilings.load(tx), dep.clock.today()));

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  await admin`insert into auth.users (id, email) values (${A}, 'ae6@test.dev'), (${B}, 'be6@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${A}, 'Conta A', 'checking')`;
  await admin`insert into app.cards (id, user_id, name, closing_day, due_day, payment_account_id) values (${CARD}, ${A}, 'Visa', 25, 5, ${ACCOUNT})`;
  dep = {
    executor: new PostgresDbTransactionExecutor(createConnection(url, 4)),
    verifier: { verify: async (t) => ({ sub: t === 'a' ? A : B, role: 'authenticated' as const }) },
    operation: new OperationRepositorySql(), proposals: new ProposalsRepositoryDrizzle(), transactions: new TransactionsRepositoryDrizzle(),
    snapshot: new SnapshotRepositoryDrizzle(), clock: new SaoPauloClock(() => new Date('2027-01-13T12:00:00Z')), ids: newId,
  };
});
afterAll(async () => {
  await admin.end();
});

describe('spending (integration)', () => {
  it('a ceiling saved twice is one row with the last amount; null keeps the category without a ceiling; B sees nothing', async () => {
    const save = (amount_text: string | null) => saveCategoryCeiling({ ...dep, ceilings }, { body: { category: 'Mercado', amount_text }, credentials: credA });
    expect((await save('1.000')).status).toBe(200);
    expect((await save('1.100')).status).toBe(200);
    const load = (sub: string) => dep.executor.withUserDbTransaction({ sub, role: 'authenticated' }, (tx) => ceilings.load(tx));
    expect(await load(A)).toEqual([{ category: 'mercado', amount: cents(110000) }]);
    expect(await load(B)).toEqual([]);
    expect((await save(null)).status).toBe(200);
    expect(await load(A)).toEqual([{ category: 'mercado', amount: null }]);
  });

  it('classifies a purchase in place; B cannot touch it', async () => {
    const id = await record();
    const change = (credentials: typeof credA) => changeCategory(dep, { transactionId: id, body: { category: 'comer fora' }, credentials });
    expect((await change(credB)).status).toBe(404);
    expect((await change(credA)).status).toBe(200);
    expect((await read()).categories).toMatchObject([{ id: 'restaurantes', spent: 8490 }]);
  });

  it('a correction undoes the old one, keeps the statement it was read from, and fails whole when data is missing', async () => {
    const id = await record({ description: 'Farmacia', amount_text: '30', date_text: '10/01/2027' });
    await admin`update app.installments set reference_month = '2027-03-01' where transaction_id = ${id}`;
    const wrong = await handleManualTransaction(dep, { body: input({ replaces_transaction_id: id, amount_text: 'uns 30' }), credentials: credA, headerKey: null });
    expect(wrong.status).toBe(422);
    expect(await admin`select 1 from app.transactions where id = ${id} and undone_at is null`).toHaveLength(1);

    const fixed = await record({ replaces_transaction_id: id, description: 'Farmácia', amount_text: '31', date_text: '10/01/2027', category: 'Remédios' });
    expect(await admin`select 1 from app.transactions where id = ${id} and undone_at is null`).toHaveLength(0);
    expect(await admin`select reference_month::text as month from app.installments where transaction_id = ${fixed}`).toEqual([{ month: '2027-03-01' }]);
    expect(await admin`select category from app.transactions where id = ${fixed}`).toEqual([{ category: 'Remédios' }]);
  });

  it('what someone pays back is linked to what they owe and comes back when undone', async () => {
    await record({ description: 'Tênis', amount_text: '240', nickname_counterpart: 'Irmão' });
    const receivableId = (await read()).people[0]?.debts[0]?.receivableId;
    const payment = await record({ type: 'income', payment_method_id: ACCOUNT, amount_text: '100', description: 'Irmão pagou', link_id: receivableId });
    expect((await read()).people).toMatchObject([{ nickname: 'Irmão', amount: 24000, debts: [{ left: 14000 }], payments: [{ id: payment, amount: 10000 }] }]);
    await admin`update app.transactions set undone_at = now() where id = ${payment}`;
    expect((await read()).people).toMatchObject([{ debts: [{ left: 24000 }], payments: [] }]);
  });

  it('the ceilings are in the export and leave with the account', async () => {
    expect(await dep.executor.withUserDbTransaction({ sub: A, role: 'authenticated' }, (tx) => new ExportRepositorySql().lines(tx, 'category_ceilings'))).toMatchObject([{ category: 'mercado' }]);
    await admin`insert into app.category_ceilings (user_id, category, amount_cents) values (${B}, 'lazer', 100)`;
    await admin`delete from auth.users where id = ${B}`;
    expect(await admin`select 1 from app.category_ceilings where user_id = ${B}`).toHaveLength(0);
  });
});
