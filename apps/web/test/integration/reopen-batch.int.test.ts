import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { BatchesRepositorySql } from '@/server/adapters/db/batches-repository-sql';
import { ProposalsRepositoryDrizzle } from '@/server/adapters/db/proposals-repository-drizzle';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';
import { TransactionsRepositoryDrizzle } from '@/server/adapters/db/transactions-repository-drizzle';
import { decideBatch } from '@/server/use-cases/documents/decide-batch';
import { reopenBatch } from '@/server/use-cases/documents/reopen-batch';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';

const A = 'ae555555-5555-4555-8555-555555555551';
const B = 'ae555555-5555-4555-8555-555555555552';
const ACCOUNT = 'ce555555-0000-4000-8000-000000000001';
const claimsOf = (sub: string) => ({ sub, role: 'authenticated' as const });
// Far in the future: the purge test shares this database and must not see these files.
const clock = new SaoPauloClock(() => new Date('2099-01-05T15:00:00Z'));
const batches = new BatchesRepositorySql();
const snapshot = new SnapshotRepositoryDrizzle();
let admin: DbConnection;
let executor: PostgresDbTransactionExecutor;

const dataOf = (description: string, amount: number) => ({
  type: 'expense', amount, totalAmount: amount, description, date: '2027-01-04', paymentMethodId: ACCOUNT, paymentMethodType: 'account', destinationId: null,
  installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, source: 'pdf',
  kind: 'transaction', transactionProposalId: null, documentInstallment: null, statementMonth: null,
});

async function seed(sha: string): Promise<{ documentId: string; batchId: string }> {
  const [documentId, batchId] = [newId(), newId()];
  await admin`insert into app.documents (id, user_id, path, mime, bytes, sha256, status, delete_at)
    values (${documentId}, ${A}, ${`${A}/${documentId}`}, 'application/pdf', 10, ${sha.repeat(64)}, 'processed', '2099-03-08T12:00:00Z')`;
  await admin`insert into app.batches (id, user_id, document_id, source) values (${batchId}, ${A}, ${documentId}, 'pdf')`;
  for (const [text, amount] of [[`MERCADO ${sha}`, 5000], [`POSTO ${sha}`, 7000]] as const) {
    await admin`insert into app.proposals (user_id, batch_id, data) values (${A}, ${batchId}, ${JSON.stringify(dataOf(text, amount))}::text::jsonb)`;
  }
  return { documentId, batchId };
}
const decide = (batchId: string, mode: 'all' | 'discard') => decideBatch(
  { executor, batches, clock, confirmation: { proposals: new ProposalsRepositoryDrizzle(), transactions: new TransactionsRepositoryDrizzle(), snapshot, clock, ids: newId } },
  claimsOf(A), batchId, { mode },
);
const reopen = (batchId: string, user = A) => reopenBatch({ executor, batches, snapshot }, claimsOf(user), batchId);

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  executor = new PostgresDbTransactionExecutor(createConnection(url, 4));
  await admin`insert into auth.users (id, email) values (${A}, 'ae5a@test.dev'), (${B}, 'ae5b@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${A}, 'Conta A', 'checking')`;
});
afterAll(async () => {
  await admin.end();
});

describe('reopening a batch (integration)', () => {
  it('discard, reopen twice and confirm; the file keeps the deletion date of the discard', async () => {
    const { documentId, batchId } = await seed('1');
    expect(await decide(batchId, 'discard')).toMatchObject({ confirmed: 0, discarded: 2 });
    const [before] = await admin`select delete_at from app.documents where id = ${documentId}`;

    expect(await reopen(batchId)).toMatchObject({ type: 'batch', items: [{ checkedByDefault: true }, { checkedByDefault: true }] });
    expect(await reopen(batchId)).toMatchObject({ type: 'batch', items: [{}, {}] });
    const [after] = await admin`select delete_at from app.documents where id = ${documentId}`;
    expect(after?.['delete_at']).toEqual(before?.['delete_at']);
    const [batch] = await admin`select decided_at from app.batches where id = ${batchId}`;
    expect(batch?.['decided_at']).toBeNull();

    expect(await decide(batchId, 'all')).toMatchObject({ confirmed: 2, discarded: 0 });
    expect(await reopen(batchId)).toEqual({ type: 'not_found' });
  });

  it('another user\'s batch and an expired one are not found', async () => {
    const { documentId, batchId } = await seed('2');
    await decide(batchId, 'discard');
    expect(await reopen(batchId, B)).toEqual({ type: 'not_found' });
    const find = (user: string) => executor.withUserDbTransaction(claimsOf(user), (tx) => batches.reopenableId(tx, documentId));
    expect(await find(A)).toBe(batchId);
    expect(await find(B)).toBeNull();

    await admin`update app.proposals set expires_at = now() - interval '1 minute' where batch_id = ${batchId}`;
    expect(await reopen(batchId)).toEqual({ type: 'not_found' });
    expect(await find(A)).toBeNull();
  });
});
