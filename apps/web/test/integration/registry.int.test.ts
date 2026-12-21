import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { RegistryRepositoryDrizzle } from '@/server/adapters/db/registry-repository-drizzle';
import { OperationRepositorySql } from '@/server/adapters/db/operation-repository-sql';
import { handleRegistry } from '@/server/use-cases/registry/handle-registry';
import type { HandlerDependencies } from '@/server/use-cases/registry/handle-registry';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';

const A = 'a3333333-3333-4333-8333-333333333333';
const B = 'b3333333-3333-4333-8333-333333333333';
let admin: DbConnection;
let dep: HandlerDependencies;

const req = (type: string, body: Record<string, unknown>, who = 'a') => ({
  type, body, credentials: { authorization: `Bearer ${who}`, cookies: {} }, headerKey: null,
});

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  await admin`insert into auth.users (id, email) values (${A}, 'a3@test.dev'), (${B}, 'b3@test.dev')`;
  dep = {
    executor: new PostgresDbTransactionExecutor(createConnection(url, 5)),
    verifier: { verify: async (t) => ({ sub: t === 'a' ? A : B, role: 'authenticated' as const }) },
    clock: new SaoPauloClock(() => new Date('2027-01-05T12:00:00Z')),
    ids: newId,
    repo: new RegistryRepositoryDrizzle(),
    operation: new OperationRepositorySql(),
  };
});
afterAll(async () => {
  await admin.end();
});

describe('registry (integration)', () => {
  it('creates account, card, income, bill and debt with balance, all for the session user', async () => {
    const account = await handleRegistry(dep, req('accounts', { idempotency_key: newId(), name: 'Itaú', type: 'checking' }));
    expect(account.status).toBe(201);
    const accountId = (account.body as { id: string }).id;
    const card = await handleRegistry(dep, req('cards', { idempotency_key: newId(), name: 'Itaú Visa', closing_day: 3, due_day: 10, payment_account_id: accountId }));
    expect(card.status).toBe(201);
    const income = await handleRegistry(dep, req('incomes', { idempotency_key: newId(), type: 'fixed', amount_text: '5.200', day: 5, account_id: accountId }));
    expect(income.status).toBe(201);
    const comp = await handleRegistry(dep, req('bills', { idempotency_key: newId(), description: 'IPVA', amount_text: '600', recurrence: 'yearly', due_day: 20, due_month: 3 }));
    expect(comp.status).toBe(201);
    const debt = await handleRegistry(dep, req('debts', { idempotency_key: newId(), type: 'revolving', creditor: 'Itaú', rate_text: '14,5% ao mês', planned_payment_text: '300', balance_text: '3.000' }));
    expect(debt.status).toBe(201);
    const [{ owner, amount }] = (await admin`select user_id as owner, amount_cents::int as amount from app.incomes where account_id = ${accountId}`) as unknown as [{ owner: string; amount: number }];
    expect(owner).toBe(A);
    expect(amount).toBe(520000);
    const anchors = await admin`select amount_cents::int as v from app.reported_balances where user_id = ${A} and debt_id is not null`;
    expect(anchors.map((x) => x.v)).toEqual([300000]);
    const events = await admin`select action from app.events where user_id = ${A}`;
    expect(events).toHaveLength(5);
  });

  it('same idempotency_key: same id and a single row', async () => {
    const key = newId();
    const body = { idempotency_key: key, name: 'Carteira', type: 'cash' };
    const a = await handleRegistry(dep, req('accounts', body));
    const b = await handleRegistry(dep, req('accounts', body));
    expect((b.body as { id: string }).id).toBe((a.body as { id: string }).id);
    const lines = await admin`select 1 from app.accounts where name = 'Carteira' and user_id = ${A}`;
    expect(lines).toHaveLength(1);
  });

  it('user B does not archive A\'s account (404, same answer as a nonexistent id)', async () => {
    const [{ id }] = (await admin`select id from app.accounts where user_id = ${A} limit 1`) as unknown as [{ id: string }];
    const r = await handleRegistry(dep, req('archive', { idempotency_key: newId(), type: 'account', id }, 'b'));
    expect(r.status).toBe(404);
    const [{ archived }] = (await admin`select archived_at is not null as archived from app.accounts where id = ${id}`) as unknown as [{ archived: boolean }];
    expect(archived).toBe(false);
  });

  it('A archives their own account', async () => {
    const [{ id }] = (await admin`select id from app.accounts where user_id = ${A} and name = 'Carteira'`) as unknown as [{ id: string }];
    const r = await handleRegistry(dep, req('archive', { idempotency_key: newId(), type: 'account', id }));
    expect(r.status).toBe(201);
    const [{ archived }] = (await admin`select archived_at is not null as archived from app.accounts where id = ${id}`) as unknown as [{ archived: boolean }];
    expect(archived).toBe(true);
  });

  it('removing a debt settles it today, and user B cannot do it', async () => {
    const [{ id }] = (await admin`select id from app.debts where user_id = ${A} limit 1`) as unknown as [{ id: string }];
    expect((await handleRegistry(dep, req('archive', { idempotency_key: newId(), type: 'debt', id }, 'b'))).status).toBe(404);
    expect((await handleRegistry(dep, req('archive', { idempotency_key: newId(), type: 'debt', id }))).status).toBe(201);
    const [{ settled }] = (await admin`select paid_off_at::text as settled from app.debts where id = ${id}`) as unknown as [{ settled: string }];
    expect(settled).toBe('2027-01-05');
  });

  it('a card pointing to another user\'s account fails (composite FK) and nothing is stored', async () => {
    const [{ id }] = (await admin`select id from app.accounts where user_id = ${A} limit 1`) as unknown as [{ id: string }];
    await expect(
      handleRegistry(dep, req('cards', { idempotency_key: newId(), name: 'Roubado', closing_day: 3, due_day: 10, payment_account_id: id }, 'b')),
    ).rejects.toThrow();
    expect(await admin`select 1 from app.cards where name = 'Roubado'`).toHaveLength(0);
  });
});
