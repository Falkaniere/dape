import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TERMS_VERSION } from '@/server/use-cases/ai/usage-control';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { DocumentsRepositorySql } from '@/server/adapters/db/documents-repository-sql';
import { TransactionsRepositoryDrizzle } from '@/server/adapters/db/transactions-repository-drizzle';
import { DiscrepanciesRepositoryDrizzle } from '@/server/adapters/db/discrepancies-repository-drizzle';
import { ExportRepositorySql } from '@/server/adapters/db/export-repository-sql';
import { BatchesRepositorySql } from '@/server/adapters/db/batches-repository-sql';
import { ProposalsRepositoryDrizzle } from '@/server/adapters/db/proposals-repository-drizzle';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';
import { AiUsageRepositorySql } from '@/server/adapters/db/ai-usage-repository-sql';
import { decideBatch } from '@/server/use-cases/documents/decide-batch';
import { processDocument } from '@/server/use-cases/documents/process-document';
import type { ProcessingDependencies } from '@/server/use-cases/documents/process-document';
import { confirmProposal } from '@/server/use-cases/proposals/confirm-proposal';
import { createProposal } from '@/server/use-cases/proposals/create-proposal';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';
import type { AiResponse } from '@/server/ports/ai-client';

const A = 'aa999999-9999-4999-8999-999999999999';
const ACCOUNT = 'ca999999-0000-4000-8000-000000000001';
const CARD = 'ca999999-0000-4000-8000-000000000002';
const DOC = 'da999999-0000-4000-8000-000000000001';
const CLAIMS = { sub: A, role: 'authenticated' as const };
const discrepancies = new DiscrepanciesRepositoryDrizzle();
let admin: DbConnection;
let executor: PostgresDbTransactionExecutor;
let dep: ProcessingDependencies;
let confirmation: Parameters<typeof decideBatch>[0]['confirmation'];
const clock = new SaoPauloClock(() => new Date('2099-03-01T12:00:00Z'));

const line = (date: string, description: string, amount: string) => ({ date_text: date, description, amount_text: amount, direction: 'debit', kind: 'charge', installment_text: null, category: null });
const statement = {
  document_type: 'card_statement', issuer_text: null, closing_text: null, due_date_text: null, total_text: '341,40', warnings: ['Uma linha está borrada.'],
  lines: [line('20/02', 'MERCADO', '84,90'), line('22/02', 'POSTO', '200,00'), line('25/02', 'CAFE', '9,50'), line('26/02', 'UBER', 'uns 80')],
};
const response = (body: unknown): AiResponse => ({
  blocks: [{ type: 'text', text: JSON.stringify(body) }], stopped: 'end', model: 'claude-sonnet-5-5', tokens: 10, usage: { input: 6, output: 4, cacheWrite: 0, cacheReading: 0 }, costMicroUsd: 321,
});

const version = () => executor.withUserDbTransaction(CLAIMS, (tx) => dep.proposals.snapshot.load(tx)).then((r) => r.dataVersion);
const count = async (description: string) => (await admin`select 1 from app.transactions where user_id = ${A} and description = ${description} and undone_at is null`).length;

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  executor = new PostgresDbTransactionExecutor(createConnection(url, 6));
  await admin`insert into auth.users (id, email) values (${A}, 'aa@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${A}, 'Conta A', 'checking')`;
  await admin`insert into app.cards (id, user_id, name, closing_day, due_day, payment_account_id) values (${CARD}, ${A}, 'Visa', 3, 10, ${ACCOUNT})`;
  await admin`update app.preferences set monthly_ai_limit_microusd = 1000000 where user_id = ${A}`;
  const snapshot = new SnapshotRepositoryDrizzle();
  const proposalsRepo = new ProposalsRepositoryDrizzle();
  const transactions = new TransactionsRepositoryDrizzle();
  const usage = new AiUsageRepositorySql();
  const documents = new DocumentsRepositorySql();
  confirmation = { proposals: proposalsRepo, transactions, snapshot, clock, ids: newId };
  dep = {
    executor, documents, batches: new BatchesRepositorySql(), storage: { download: async () => new TextEncoder().encode('%PDF-1.4 sintético') },
    ai: { converse: async () => response(statement) }, usage: { usage, clock },
    proposals: { repo: proposalsRepo, snapshot, clock, ids: newId }, ids: newId,
  };
  await executor.withUserDbTransaction(CLAIMS, (tx) => usage.acceptConsent(tx, TERMS_VERSION), { write: true });
  await executor.withUserDbTransaction(CLAIMS, (tx) => documents.insert(tx, { id: DOC, path: `${A}/${DOC}`, mime: 'application/pdf', bytes: 20, sha256: 'b'.repeat(64), deleteAt: new Date('2099-03-08T12:00:00Z') }), { write: true });
  // manual transaction of R$ 84,90 on 20/02 on the card: the PDF's MERCADO is a likely duplicate of it
  await executor.withUserDbTransaction(CLAIMS, async (tx) => {
    const p = await createProposal(
      { repo: proposalsRepo, snapshot, clock, ids: newId }, tx,
      { type: 'expense', amount_text: '84,90', description: 'Mercado manual', date_text: '20/02', payment_method_id: CARD, destination_id: null, installments_text: null, interest_text: null, category: null, reversed_transaction_id: null, link_id: null, nickname_counterpart: null },
      'manual',
    );
    await confirmProposal(confirmation, tx, p.proposal_id, { confirmAnyway: false });
  }, { write: true });
});
afterAll(async () => {
  await admin.end();
});

describe('document → batch → decision (integration, fake AI)', () => {
  it('reads the statement, creates the batch with pending proposals and does NOT change the Map; the duplicate and "uns 80" start unchecked', async () => {
    const before = await version();
    const r = await processDocument(dep, CLAIMS, 'jwt', { documentId: DOC, paymentMethodId: CARD });
    expect(r.type).toBe('batch');
    if (r.type !== 'batch') return;
    expect(r.items).toHaveLength(4);
    expect(r.items.map((i) => i.checkedByDefault)).toEqual([false, true, true, false]);
    expect(r.items[0]?.duplicate).toEqual({ type: 'recorded', recordedAs: expect.stringMatching(/|$/) as string, similar: { description: 'Mercado manual', date: '2099-02-20' } });
    expect(r.items[3]?.status).toBe('needs_data');
    expect(r).toMatchObject({ documentTotal: 34140, carried: 0, warnings: ['Uma linha está borrada.'] });
    expect(await version()).toBe(before);
    expect(await admin`select 1 from app.proposals where batch_id = ${r.batchId} and status = 'pending'`).toHaveLength(4);
    expect((await admin`select status from app.documents where id = ${DOC}`)[0]?.['status']).toBe('processed');
    const [u] = await admin`select spending_microusd::int as g, reserved_microusd::int as r from app.ai_usage_monthly where user_id = ${A}`;
    expect(u).toEqual({ g: 321, r: 0 });

    // "Confirmar todas": only POSTO and CAFE (no duplicate and complete); MERCADO and UBER are discarded
    const decision = await decideBatch({ executor, batches: dep.batches, discrepancies, confirmation, clock }, CLAIMS, r.batchId, { mode: 'all' });
    expect(decision).toEqual({ type: 'decided', confirmed: 2, discarded: 2, notConfirmed: [], discrepancy: 4700 });
    expect(await count('POSTO')).toBe(1);
    expect(await count('CAFE')).toBe(1);
    expect(await count('MERCADO')).toBe(0);
    expect(await version()).toBeGreaterThan(before);
    const [batch] = await admin`select decided_at is not null as decided from app.batches where id = ${r.batchId}`;
    expect(batch?.['decided']).toBe(true);
    const [d] = await admin`select delete_at from app.documents where id = ${DOC}`;
    expect((d?.['delete_at'] as Date).toISOString()).toBe('2099-03-02T12:00:00.000Z');
    expect((await admin`select status::text as s from app.proposals where batch_id = ${r.batchId} order by created_at, id`).map((x) => x['s'])).toEqual(['discarded', 'confirmed', 'confirmed', 'discarded']);
  });

  it('deciding the same batch again duplicates nothing', async () => {
    const id = String((await admin`select id from app.batches where user_id = ${A}`)[0]?.['id']);
    const r = await decideBatch({ executor, batches: dep.batches, discrepancies, confirmation, clock }, CLAIMS, id, { mode: 'all' });
    expect(r).toMatchObject({ type: 'decided', confirmed: 2, discarded: 2 });
    expect(await count('POSTO')).toBe(1);
  });

  it('another user\'s batch is "not found" (RLS)', async () => {
    const B = 'bb999999-9999-4999-8999-999999999999';
    await admin`insert into auth.users (id, email) values (${B}, 'bb@test.dev')`;
    const id = String((await admin`select id from app.batches where user_id = ${A}`)[0]?.['id']);
    const r = await decideBatch({ executor, batches: dep.batches, discrepancies, confirmation, clock }, { sub: B, role: 'authenticated' }, id, { mode: 'all' });
    expect(r).toEqual({ type: 'not_found' });
  });

  it('the difference stays pending, once, until the user solves it; only the owner sees it, and it is exported and deleted with the account', async () => {
    // 341,40 − 200,00 − 9,50 − 84,90 already in the app
    const read = (sub = A) => executor.withUserDbTransaction({ sub, role: 'authenticated' }, (tx) => discrepancies.pending(tx));
    const [pending, ...others] = await read();
    expect(others).toEqual([]);
    expect(pending).toMatchObject({ amount: 4700, cardName: 'Visa', referenceMonth: null });
    const set = (status: 'pending' | 'resolved', sub = A) => executor.withUserDbTransaction({ sub, role: 'authenticated' }, (tx) => discrepancies.setStatus(tx, pending!.id, status), { write: true });
    const B = 'bb999999-9999-4999-8999-999999999999';
    expect(await read(B)).toEqual([]);
    expect(await set('resolved', B)).toBe(false);
    expect(await set('resolved')).toBe(true);
    expect(await read()).toEqual([]);
    expect(await set('pending')).toBe(true);
    expect(await executor.withUserDbTransaction(CLAIMS, (tx) => new ExportRepositorySql().lines(tx, 'discrepancies'))).toHaveLength(1);
    await admin`delete from auth.users where id = ${A}`;
    expect(await admin`select 1 from app.discrepancies where user_id = ${A}`).toHaveLength(0);
  });
});
