import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { TransactionsRepositoryDrizzle } from '@/server/adapters/db/transactions-repository-drizzle';
import { OperationRepositorySql } from '@/server/adapters/db/operation-repository-sql';
import { ProposalsRepositoryDrizzle } from '@/server/adapters/db/proposals-repository-drizzle';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';
import { createProposal } from '@/server/use-cases/proposals/create-proposal';
import { handleManualTransaction } from '@/server/use-cases/proposals/manual-transaction-handler';
import { handleConfirmation, handleUndo } from '@/server/use-cases/proposals/proposals-handler';
import type { ProposalsHandlerDependencies } from '@/server/use-cases/proposals/proposals-handler';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';

const A = 'a5555555-5555-4555-8555-555555555555';
const B = 'b5555555-5555-4555-8555-555555555555';
const ACCOUNT = 'c5555555-0000-4000-8000-000000000001';
const CARD = 'c5555555-0000-4000-8000-000000000002';
let admin: DbConnection;
let dep: ProposalsHandlerDependencies;
const credA = { authorization: 'Bearer a', cookies: {} };

const input = (over: Record<string, unknown> = {}) => ({
  type: 'expense' as const, amount_text: '84,90', description: 'Mercado', date_text: null, payment_method_id: ACCOUNT, destination_id: null,
  installments_text: null, interest_text: null, category: null, reversed_transaction_id: null, link_id: null, nickname_counterpart: null, ...over,
});
const propose = (over: Record<string, unknown> = {}, sub = A) =>
  dep.executor.withUserDbTransaction({ sub, role: 'authenticated' }, (tx) => createProposal({ repo: dep.proposals, snapshot: dep.snapshot, clock: dep.clock, ids: dep.ids }, tx, input(over), 'chat'), { write: true });

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 3);
  await admin`insert into auth.users (id, email) values (${A}, 'a5@test.dev'), (${B}, 'b5@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${A}, 'Conta A', 'checking')`;
  await admin`insert into app.cards (id, user_id, name, closing_day, due_day, payment_account_id) values (${CARD}, ${A}, 'Visa', 3, 10, ${ACCOUNT})`;
  dep = {
    executor: new PostgresDbTransactionExecutor(createConnection(url, 8)),
    verifier: { verify: async (t) => ({ sub: t === 'a' ? A : B, role: 'authenticated' as const }) },
    operation: new OperationRepositorySql(), proposals: new ProposalsRepositoryDrizzle(), transactions: new TransactionsRepositoryDrizzle(),
    snapshot: new SnapshotRepositoryDrizzle(), clock: new SaoPauloClock(() => new Date('2027-01-05T12:00:00Z')), ids: newId,
  };
});
afterAll(async () => {
  await admin.end();
});

const countTransactions = async (description: string) => (await admin`select 1 from app.transactions where user_id = ${A} and description = ${description} and undone_at is null`).length;

describe('confirm and undo (integration)', () => {
  it('two concurrent confirmations of the same proposal create 1 transaction', async () => {
    const p = await propose({ description: 'Concorrente', amount_text: '10' });
    const confirm = () => handleConfirmation(dep, { proposalId: p.proposal_id, body: null, credentials: credA });
    const [a, b] = await Promise.all([confirm(), confirm()]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(await countTransactions('Concorrente')).toBe(1);
    expect(await admin`select 1 from app.events where user_id = ${A} and action = 'confirm'`).toHaveLength(1);
  });

  it('a correction stores the new transaction and the old proposal can no longer be confirmed', async () => {
    const p = await propose({ description: 'Errado', amount_text: '31', nickname_counterpart: 'Bia' });
    const correct = () => handleManualTransaction(dep, { body: { ...input({ description: 'Corrigido', amount_text: '32' }), idempotency_key: newId(), replaces_proposal_id: p.proposal_id }, credentials: credA, headerKey: null });
    expect((await correct()).status).toBe(201);
    expect((await handleConfirmation(dep, { proposalId: p.proposal_id, body: null, credentials: credA })).status).toBe(409);
    expect((await correct()).status).toBe(409);
    expect(await countTransactions('Corrigido')).toBe(1);
    expect(await countTransactions('Errado')).toBe(0);
    expect(await admin`select 1 from app.proposals where user_id = ${A} and status = 'pending' and data ->> 'transactionProposalId' = ${p.proposal_id}`).toHaveLength(0);
  });

  it('likely duplicate → 409; with confirm_anyway → 201', async () => {
    const first = await propose({ description: 'Padaria', amount_text: '12,50' });
    expect((await handleConfirmation(dep, { proposalId: first.proposal_id, body: null, credentials: credA })).status).toBe(201);
    const second = await propose({ description: 'Padaria', amount_text: '12,50' });
    expect(second.duplicate_suspicions).toHaveLength(1);
    const locked = await handleConfirmation(dep, { proposalId: second.proposal_id, body: null, credentials: credA });
    expect(locked.status).toBe(409);
    expect(JSON.stringify(locked.body)).toContain('Padaria');
    expect(await countTransactions('Padaria')).toBe(1);
    expect((await handleConfirmation(dep, { proposalId: second.proposal_id, body: { confirm_anyway: true }, credentials: credA })).status).toBe(201);
    expect(await countTransactions('Padaria')).toBe(2);
  });

  it('10x on the card: 10 installments and statements created; undo removes from the snapshot; undo twice → 200 and 1 event', async () => {
    const p = await propose({ description: 'TV', amount_text: '1.800', payment_method_id: CARD, installments_text: '10x' });
    const r = await handleConfirmation(dep, { proposalId: p.proposal_id, body: null, credentials: credA });
    expect(r.status).toBe(201);
    const lid = (r.body as { transaction_id: string }).transaction_id;
    expect(await admin`select 1 from app.installments where transaction_id = ${lid}`).toHaveLength(10);
    const statements = await admin`select reference_month::text as c from app.statements where card_id = ${CARD} order by reference_month`;
    expect(statements[0]?.['c']).toBe('2027-02-01');
    expect(statements).toHaveLength(10);

    const snapshotBefore = await dep.executor.withUserDbTransaction({ sub: A, role: 'authenticated' }, (tx) => dep.snapshot.load(tx));
    expect(snapshotBefore.snapshot.transactions.some((l) => l.id === lid)).toBe(true);
    expect((await handleUndo(dep, { transactionId: lid, credentials: credA })).status).toBe(200);
    expect((await handleUndo(dep, { transactionId: lid, credentials: credA })).status).toBe(200);
    const after = await dep.executor.withUserDbTransaction({ sub: A, role: 'authenticated' }, (tx) => dep.snapshot.load(tx));
    expect(after.snapshot.transactions.some((l) => l.id === lid)).toBe(false);
    expect(after.snapshot.installments.some((x) => x.transactionId === lid)).toBe(false);
    expect(await admin`select 1 from app.events where user_id = ${A} and action = 'undo' and entity_id = ${lid}`).toHaveLength(1);
    expect(after.dataVersion).toBeGreaterThan(snapshotBefore.dataVersion);
  });

  it('B neither confirms nor undoes A\'s things (404)', async () => {
    const p = await propose({ description: 'Privado', amount_text: '5' });
    const credB = { authorization: 'Bearer b', cookies: {} };
    expect((await handleConfirmation(dep, { proposalId: p.proposal_id, body: null, credentials: credB })).status).toBe(404);
    const [{ id }] = (await admin`select id from app.transactions where user_id = ${A} limit 1`) as unknown as [{ id: string }];
    expect((await handleUndo(dep, { transactionId: id, credentials: credB })).status).toBe(404);
  });

  it('counterpart: confirming the purchase creates the counterpart and the dateless receivable', async () => {
    const p = await propose({ description: 'Presente', amount_text: '200', nickname_counterpart: 'Maria' });
    await handleConfirmation(dep, { proposalId: p.proposal_id, body: null, credentials: credA });
    const lines = await admin`select t.nickname, ar.amount_cents::int as amount, ar.combined_date from app.receivables ar join app.counterparts t on t.id = ar.counterpart_id where ar.user_id = ${A}`;
    expect(lines).toEqual([{ nickname: 'Maria', amount: 20000, combined_date: null }]);
  });
});
