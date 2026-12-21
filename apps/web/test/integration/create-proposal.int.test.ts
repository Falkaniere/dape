import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { ConnectionDb } from '@/server/adapters/db/connection';
import { ExecutorTransactionalPostgres } from '@/server/adapters/db/with-user-transaction';
import { RepositoryProposalsDrizzle } from '@/server/adapters/db/repository-proposals-drizzle';
import { RepositorySnapshotDrizzle } from '@/server/adapters/db/repository-snapshot-drizzle';
import { createProposal } from '@/server/use-cases/proposals/create-proposal';
import { newId } from '@/server/infra/ids';
import { ClockSaoPaulo } from '@/server/infra/clock-sao-paulo';

const A = 'a4444444-4444-4444-8444-444444444444';
const B = 'b4444444-4444-4444-8444-444444444444';
const ACCOUNT_A = 'c4444444-0000-4000-8000-000000000001';
let admin: ConnectionDb;
let executor: ExecutorTransactionalPostgres;
const dep = () => ({
  repo: new RepositoryProposalsDrizzle(), snapshot: new RepositorySnapshotDrizzle(),
  clock: new ClockSaoPaulo(() => new Date('2027-01-05T12:00:00Z')), ids: newId,
});

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TEST'] as string;
  admin = createConnection(url, 2);
  executor = new ExecutorTransactionalPostgres(createConnection(url, 3));
  await admin`insert into auth.users (id, email) values (${A}, 'a4@test.dev'), (${B}, 'b4@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT_A}, ${A}, 'Conta A', 'checking')`;
});
afterAll(async () => {
  await admin.end();
});

const input = (method: string) => ({
  type: 'expense' as const, value_text: '84,90', description: 'Mercado', date_text: null, method_id: method, destination_id: null,
  installments_text: null, interest_text: null, category: null, reverses_entry_id: null, link_id: null, counterparty_nickname: null,
});

describe('createProposal (integration)', () => {
  it('saves the session user\'s pending proposal, without affecting entries or version_data', async () => {
    const [{ before }] = (await admin`select version_data::int as before from app.users where user_id = ${A}`) as unknown as [{ before: number }];
    const r = await executor.withUserTransaction({ sub: A, role: 'authenticated' }, (tx) => createProposal(dep(), tx, input(ACCOUNT_A), 'chat'), { write: true });
    expect(r.status).toBe('pending');
    const [line] = await admin`select user_id, status, data from app.proposals where id = ${r.proposal_id}`;
    expect(line).toMatchObject({ user_id: A, status: 'pending' });
    expect((line as { data: { value: number } }).data.value).toBe(8490);
    expect(await admin`select 1 from app.entries where user_id = ${A}`).toHaveLength(0);
    const [{ after }] = (await admin`select version_data::int as after from app.users where user_id = ${A}`) as unknown as [{ after: number }];
    expect(after).toBe(before);
  });

  it('user B using A\'s account gets the same answer as a nonexistent id', async () => {
    const r = await executor.withUserTransaction({ sub: B, role: 'authenticated' }, (tx) => createProposal(dep(), tx, input(ACCOUNT_A), 'chat'), { write: true });
    expect(r.status).toBe('data_needs');
    expect(r.missing).toEqual([{ field: 'method', question: 'Foi em qual conta ou cartão?' }]);
  });
});
