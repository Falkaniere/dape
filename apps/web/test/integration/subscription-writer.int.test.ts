import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { SubscriptionsRepositorySql } from '@/server/adapters/db/subscriptions-repository-sql';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { SubscriptionWriterSql } from '@/server/privileged/subscription-writer-sql';
import type { SubscriptionChange } from '@/server/ports/subscription-sync';

const A = 'e8888888-8888-4888-8888-888888888888';
const change: SubscriptionChange = {
  plan: 'plus', status: 'active', currentPeriodEnd: new Date('2027-04-10T12:00:00Z'), pastDueSince: null,
  cancelAtPeriodEnd: false, customerId: 'cus_int', subscriptionId: 'sub_int',
};
let admin: DbConnection;
let writer: SubscriptionWriterSql;
let executor: PostgresDbTransactionExecutor;

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  writer = new SubscriptionWriterSql(createConnection(url, 2));
  executor = new PostgresDbTransactionExecutor(createConnection(url, 2));
  await admin`insert into auth.users (id, email) values (${A}, 'e8@test.dev')`;
});
afterAll(async () => {
  await admin.end();
});

describe('subscription writer (integration)', () => {
  it('applies an event once and the user reads the result', async () => {
    const event = { id: 'evt_int_1', type: 'invoice.paid' };
    expect(await writer.apply(A, event, () => change)).toBe('applied');
    expect(await writer.apply(A, event, () => ({ ...change, status: 'canceled' }))).toBe('duplicate');
    const own = await executor.withUserDbTransaction({ sub: A, role: 'authenticated' }, (tx) => new SubscriptionsRepositorySql().current(tx));
    expect(own).toMatchObject({ status: 'active', customerId: 'cus_int', subscriptionId: 'sub_int' });
    expect(await writer.openOf(A)).toBe('sub_int');
    expect(await writer.open()).toContainEqual({ userId: A, subscriptionId: 'sub_int' });
  });

  it('a failed write does not record the event', async () => {
    const event = { id: 'evt_int_2', type: 'invoice.paid' };
    await expect(writer.apply(A, event, () => { throw new Error('unknown_price'); })).rejects.toThrow('unknown_price');
    expect(await writer.apply(A, event, () => null)).toBe('applied');
  });

  it('a user that no longer exists', async () => {
    expect(await writer.apply('e8888888-0000-4000-8000-000000000000', null, () => change)).toBe('unknown_user');
  });
});
