import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { ConnectionDb } from '@/server/adapters/db/connection';
import { ExecutorTransactionalPostgres } from '@/server/adapters/db/with-user-transaction';
import { RepositoryDocumentsSql } from '@/server/adapters/db/repository-documents-sql';
import { RepositoryEntriesDrizzle } from '@/server/adapters/db/repository-entries-drizzle';
import { RepositoryBatchesSql } from '@/server/adapters/db/repository-batches-sql';
import { RepositoryProposalsDrizzle } from '@/server/adapters/db/repository-proposals-drizzle';
import { RepositorySnapshotDrizzle } from '@/server/adapters/db/repository-snapshot-drizzle';
import { RepositoryUsageAiSql } from '@/server/adapters/db/repository-usage-ai-sql';
import { decideBatch } from '@/server/use-cases/documents/decide-batch';
import { processDocument } from '@/server/use-cases/documents/process-document';
import type { ProcessingDependencies } from '@/server/use-cases/documents/process-document';
import { confirmProposal } from '@/server/use-cases/proposals/confirm-proposal';
import { createProposal } from '@/server/use-cases/proposals/create-proposal';
import { newId } from '@/server/infra/ids';
import { ClockSaoPaulo } from '@/server/infra/clock-sao-paulo';
import type { ResponseAi } from '@/server/ports/client-ai';

const A = 'aa999999-9999-4999-8999-999999999999';
const Account = 'ca999999-0000-4000-8000-000000000001';
const Card = 'ca999999-0000-4000-8000-000000000002';
const DOC = 'da999999-0000-4000-8000-000000000001';
const CLAIMS = { sub: A, role: 'authenticated' as const };
let admin: ConnectionDb;
let executor: ExecutorTransactionalPostgres;
let dep: ProcessingDependencies;
let confirmation: Parameters<typeof decideBatch>[0]['confirmation'];
const clock = new ClockSaoPaulo(() => new Date('2099-03-01T12:00:00Z'));

const line = (date: string, description: string, value: string) => ({ date_text: date, description, value_text: value, nature: 'debit', installment_text: null });
const invoice = {
  type_document: 'invoice_card', issuer_text: null, closing_text: null, due_date_text: null, total_text: '294,40', notices: [],
  lines: [line('20/02', 'Market', '84,90'), line('22/02', 'Station', '200,00'), line('25/02', 'CAFE', '9,50'), line('26/02', 'UBER', 'uns 80')],
};
const response = (body: unknown): ResponseAi => ({
  blocks: [{ type: 'text', text: JSON.stringify(body) }], stopped: 'end', model: 'claude-sonnet-5-5', tokens: 10, usage: { input: 6, output: 4, cacheWrite: 0, cacheReading: 0 }, costMicroUsd: 321,
});

const version = () => executor.withUserTransaction(CLAIMS, (tx) => dep.proposals.snapshot.load(tx)).then((r) => r.versionData);
const count = async (description: string) => (await admin`select 1 from app.entries where user_id = ${A} and description = ${description} and undone_at is null`).length;

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TEST'] as string;
  admin = createConnection(url, 2);
  executor = new ExecutorTransactionalPostgres(createConnection(url, 6));
  await admin`insert into auth.users (id, email) values (${A}, 'aa@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${Account}, ${A}, 'Conta A', 'checking')`;
  await admin`insert into app.cards (id, user_id, name, day_closing, day_due_date, account_payment_id) values (${Card}, ${A}, 'Visa', 3, 10, ${Account})`;
  await admin`update app.preferences set limit_ai_monthly_microusd = 1000000 where user_id = ${A}`;
  const snapshot = new RepositorySnapshotDrizzle();
  const proposalsRepo = new RepositoryProposalsDrizzle();
  const entries = new RepositoryEntriesDrizzle();
  const usage = new RepositoryUsageAiSql();
  const documents = new RepositoryDocumentsSql();
  confirmation = { proposals: proposalsRepo, entries, snapshot, clock, ids: newId };
  dep = {
    executor, documents, batches: new RepositoryBatchesSql(), storage: { download: async () => new TextEncoder().encode('%PDF-1.4 sintético') },
    ai: { chat: async () => response(invoice) }, usage: { usage, clock },
    proposals: { repo: proposalsRepo, snapshot, clock, ids: newId }, ids: newId,
  };
  await executor.withUserTransaction(CLAIMS, (tx) => usage.acceptConsent(tx, 'v1'), { write: true });
  await executor.withUserTransaction(CLAIMS, (tx) => documents.insert(tx, { id: DOC, path: `${A}/${DOC}`, mime: 'application/pdf', bytes: 20, sha256: 'b'.repeat(64), eraseAt: new Date('2099-03-08T12:00:00Z') }), { write: true });
  // manual entry of R$ 84,90 on 02-20 on the card: the PDF\'s MERCADO is a probable duplicate of it
  await executor.withUserTransaction(CLAIMS, async (tx) => {
    const p = await createProposal(
      { repo: proposalsRepo, snapshot, clock, ids: newId }, tx,
      { type: 'expense', value_text: '84,90', description: 'Mercado manual', date_text: '20/02', method_id: Card, destination_id: null, installments_text: null, interest_text: null, category: null, reverses_entry_id: null, link_id: null, counterparty_nickname: null },
      'manual',
    );
    await confirmProposal(confirmation, tx, p.proposal_id, { confirmAnyway: false });
  }, { write: true });
});
afterAll(async () => {
  await admin.end();
});

describe('document → batch → decision (integration, fake AI)', () => {
  it('reads the invoice, creates the batch with pending proposals and does NOT change the Map; the duplicate and "uns 80" start unchecked', async () => {
    const before = await version();
    const r = await processDocument(dep, CLAIMS, 'jwt', { documentId: DOC, methodId: Card });
    expect(r.type).toBe('batch');
    if (r.type !== 'batch') return;
    expect(r.items).toHaveLength(4);
    expect(r.items.map((i) => i.markedByDefault)).toEqual([false, true, true, false]);
    expect(r.items[0]?.suspiciousDuplicate).toHaveLength(1);
    expect(r.items[3]?.status).toBe('data_needs');
    expect(r.reconciliation).toMatchObject({ type: 'difference' }); // 294,40 of the total vs 84,90 + 200,00 + 9,50 + (uns 80 unreadable)
    expect(await version()).toBe(before);
    expect(await admin`select 1 from app.proposals where batch_id = ${r.batchId} and status = 'pending'`).toHaveLength(4);
    expect((await admin`select status from app.documents where id = ${DOC}`)[0]?.['status']).toBe('processed');
    const [u] = await admin`select spending_microusd::int as g, reserved_microusd::int as r from app.usage_ai_monthly where user_id = ${A}`;
    expect(u).toEqual({ g: 321, r: 0 });

    // "Confirmar todas": only POSTO and CAFE (no duplicate and complete); MERCADO and UBER are discarded
    const decision = await decideBatch({ executor, batches: dep.batches, confirmation, clock }, CLAIMS, r.batchId, { mode: 'all' });
    expect(decision).toEqual({ type: 'decided', confirmed: 2, discarded: 2, notConfirmed: [] });
    expect(await count('Station')).toBe(1);
    expect(await count('CAFE')).toBe(1);
    expect(await count('Market')).toBe(0);
    expect(await version()).toBeGreaterThan(before);
    const [batch] = await admin`select decided_at is not null as decided from app.batches where id = ${r.batchId}`;
    expect(batch?.['decided']).toBe(true);
    const [d] = await admin`select erase_at from app.documents where id = ${DOC}`;
    expect((d?.['erase_at'] as Date).toISOString()).toBe('2099-03-02T12:00:00.000Z');
    expect((await admin`select status::text as s from app.proposals where batch_id = ${r.batchId} order by created_at, id`).map((x) => x['s'])).toEqual(['discarded', 'confirmed', 'confirmed', 'discarded']);
  });

  it('deciding the same batch again does not duplicate anything', async () => {
    const id = String((await admin`select id from app.batches where user_id = ${A}`)[0]?.['id']);
    const r = await decideBatch({ executor, batches: dep.batches, confirmation, clock }, CLAIMS, id, { mode: 'all' });
    expect(r).toMatchObject({ type: 'decided', confirmed: 0, discarded: 0 });
    expect(await count('Station')).toBe(1);
  });

  it('another user\'s batch is "not found" (RLS)', async () => {
    const B = 'bb999999-9999-4999-8999-999999999999';
    await admin`insert into auth.users (id, email) values (${B}, 'bb@test.dev')`;
    const id = String((await admin`select id from app.batches where user_id = ${A}`)[0]?.['id']);
    const r = await decideBatch({ executor, batches: dep.batches, confirmation, clock }, { sub: B, role: 'authenticated' }, id, { mode: 'all' });
    expect(r).toEqual({ type: 'not_found' });
  });
});
