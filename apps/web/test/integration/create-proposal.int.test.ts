import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { ProposalsRepositoryDrizzle } from '@/server/adapters/db/proposals-repository-drizzle';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';
import { createProposal } from '@/server/use-cases/proposals/create-proposal';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';

const A = 'a4444444-4444-4444-8444-444444444444';
const B = 'b4444444-4444-4444-8444-444444444444';
const ACCOUNT_A = 'c4444444-0000-4000-8000-000000000001';
let admin: DbConnection;
let executor: PostgresDbTransactionExecutor;
const dep = () => ({
  repo: new ProposalsRepositoryDrizzle(), snapshot: new SnapshotRepositoryDrizzle(),
  clock: new SaoPauloClock(() => new Date('2027-01-05T12:00:00Z')), ids: newId,
});

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  executor = new PostgresDbTransactionExecutor(createConnection(url, 3));
  await admin`insert into auth.users (id, email) values (${A}, 'a4@test.dev'), (${B}, 'b4@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT_A}, ${A}, 'Conta A', 'checking')`;
});
afterAll(async () => {
  await admin.end();
});

const input = (paymentMethod: string) => ({
  type: 'expense' as const, amount_text: '84,90', description: 'Mercado', date_text: null, payment_method_id: paymentMethod, destination_id: null,
  installments_text: null, interest_text: null, category: null, reversed_transaction_id: null, link_id: null, nickname_counterpart: null,
});

describe('createProposal (integration)', () => {
  it('stores the session user\'s pending proposal, without affecting transactions or data_version', async () => {
    const [{ before }] = (await admin`select data_version::int as before from app.profiles where user_id = ${A}`) as unknown as [{ before: number }];
    const r = await executor.withUserDbTransaction({ sub: A, role: 'authenticated' }, (tx) => createProposal(dep(), tx, input(ACCOUNT_A), 'chat'), { write: true });
    expect(r.status).toBe('pending');
    const [line] = await admin`select user_id, status, data from app.proposals where id = ${r.proposal_id}`;
    expect(line).toMatchObject({ user_id: A, status: 'pending' });
    expect((line as { data: { amount: number } }).data.amount).toBe(8490);
    expect(await admin`select 1 from app.transactions where user_id = ${A}`).toHaveLength(0);
    const [{ after }] = (await admin`select data_version::int as after from app.profiles where user_id = ${A}`) as unknown as [{ after: number }];
    expect(after).toBe(before);
  });

  it('user B using A\'s account gets the same answer as a nonexistent id', async () => {
    const r = await executor.withUserDbTransaction({ sub: B, role: 'authenticated' }, (tx) => createProposal(dep(), tx, input(ACCOUNT_A), 'chat'), { write: true });
    expect(r.status).toBe('needs_data');
    expect(r.missing).toEqual([{ field: 'paymentMethod', question: 'Foi em qual conta ou cartão?' }]);
  });
});
