import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { OperationRepositorySql } from '@/server/adapters/db/operation-repository-sql';
import { ProposalsRepositoryDrizzle } from '@/server/adapters/db/proposals-repository-drizzle';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';
import { TransactionsRepositoryDrizzle } from '@/server/adapters/db/transactions-repository-drizzle';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';
import { handlePayItem } from '@/server/use-cases/bills/pay-item';
import { handleSettleStatement } from '@/server/use-cases/bills/settle-statement';
import { handleUndo } from '@/server/use-cases/proposals/proposals-handler';
import type { ProposalsHandlerDependencies } from '@/server/use-cases/proposals/proposals-handler';

const A = 'ae777777-7777-4777-8777-777777777777';
const B = 'be777777-7777-4777-8777-777777777777';
const [ACCOUNT, POWER, WATER] = [1, 2, 3].map((n) => `ce777777-0000-4000-8000-00000000000${n}`) as [string, string, string];
const as = (user: string) => ({ authorization: `Bearer ${user}`, cookies: {} });
let admin: DbConnection;
let dep: ProposalsHandlerDependencies;

const pay = (over: object = {}, credentials = as('a')) => handlePayItem(dep, {
  body: { idempotency_key: newId(), kind: 'bill', id: POWER, reference_month: '2027-02', amount_text: '245', date: '2027-01-13', account_id: ACCOUNT, ...over }, credentials,
});
const count = async (table: 'transactions' | 'proposals') => (await admin`select 1 from ${admin(`app.${table}`)} where user_id = ${A}`).length;

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  await admin`insert into auth.users (id, email) values (${A}, 'ae7@test.dev'), (${B}, 'be7@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${A}, 'Conta A', 'checking')`;
  await admin`insert into app.bills (id, user_id, description, amount_cents, recurrence, due_day, start_date) values
    (${POWER}, ${A}, 'Luz', 24500, 'monthly', 15, '2026-01-01'), (${WATER}, ${A}, 'Água', 9000, 'monthly', 10, '2026-01-01')`;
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

describe('bill payments (integration)', () => {
  it('a refused payment leaves nothing behind, and nobody pays the bill of another user', async () => {
    expect((await pay({ amount_text: 'uns 200' })).status).toBe(422);
    expect((await pay({}, as('b'))).status).toBe(409);
    expect([await count('transactions'), await count('proposals')]).toEqual([0, 0]);
  });
  it('two taps at the same time record one payment, for the month it is due', async () => {
    const statuses = (await Promise.all([pay(), pay()])).map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409]);
    expect(await admin`select reference_month::text as month, date::text from app.transactions where user_id = ${A}`).toEqual([{ month: '2027-02-01', date: '2027-01-13' }]);
  });
  it('a partial statement payment keeps the rest owed; the bank total is stored when settled and forgotten when undone', async () => {
    const [CARD, STATEMENT] = [4, 5].map((n) => `ce777777-0000-4000-8000-00000000000${n}`) as [string, string];
    await admin`insert into app.cards (id, user_id, name, closing_day, due_day, payment_account_id) values (${CARD}, ${A}, 'Nubank', 3, 10, ${ACCOUNT})`;
    await admin`insert into app.statements (id, user_id, card_id, reference_month, closes_at, due_at) values (${STATEMENT}, ${A}, ${CARD}, '2027-01-01', '2027-01-03', '2027-01-11')`;
    await admin`insert into app.transactions (user_id, type, description, amount_cents, total_amount_cents, date, card_id) values (${A}, 'expense', 'Mercado', 70000, 70000, '2027-01-02', ${CARD})`;
    const total = async () => (await admin`select reported_total_cents::int as total from app.statements where id = ${STATEMENT}`)[0]?.['total'];
    const statement = { kind: 'statement', id: STATEMENT, reference_month: '2027-01' };
    expect((await pay({ ...statement, amount_text: '500' })).status).toBe(201);
    expect(await total()).toBeNull();
    const settle = (settled: boolean, user = 'a') => handleSettleStatement(dep, { body: { id: STATEMENT, settled }, credentials: as(user) });
    expect((await settle(true, 'b')).status).toBe(409);
    expect([(await settle(true)).status, await total()]).toEqual([200, 50000]);
    expect([(await settle(false)).status, await total()]).toEqual([200, null]);
    const last = await pay({ ...statement, amount_text: '150', settles: true });
    expect([last.status, await total()]).toEqual([201, 65000]);
    await handleUndo(dep, { transactionId: (last.body as { transaction_id: string }).transaction_id, credentials: as('a') });
    expect(await total()).toBeNull();
    // Paid in full, a purchase recorded later does not open it again.
    expect((await pay({ ...statement, amount_text: '200' })).status).toBe(201);
    expect(await total()).toBe(70000);
    await admin`insert into app.transactions (user_id, type, description, amount_cents, total_amount_cents, date, card_id) values (${A}, 'expense', 'Esquecida', 30000, 30000, '2027-01-02', ${CARD})`;
    expect((await pay({ ...statement, amount_text: '300' })).status).toBe(409);
  });
  it('the same request twice is one payment; undone, the bill can be paid again', async () => {
    const key = newId();
    const water = { id: WATER, amount_text: '90', idempotency_key: key };
    const first = await pay(water);
    expect(await pay(water)).toEqual({ status: 200, body: { ...(first.body as object), repeated: true } });
    await admin`update app.transactions set undone_at = now() where bill_id = ${WATER}`;
    expect((await pay({ ...water, idempotency_key: newId() })).status).toBe(201);
  });
});
