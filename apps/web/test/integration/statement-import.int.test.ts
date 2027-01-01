import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TERMS_VERSION } from '@/server/use-cases/ai/usage-control';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { DocumentsRepositorySql } from '@/server/adapters/db/documents-repository-sql';
import { TransactionsRepositoryDrizzle } from '@/server/adapters/db/transactions-repository-drizzle';
import { DiscrepanciesRepositoryDrizzle } from '@/server/adapters/db/discrepancies-repository-drizzle';
import { BatchesRepositorySql } from '@/server/adapters/db/batches-repository-sql';
import { ProposalsRepositoryDrizzle } from '@/server/adapters/db/proposals-repository-drizzle';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';
import { AiUsageRepositorySql } from '@/server/adapters/db/ai-usage-repository-sql';
import { decideBatch } from '@/server/use-cases/documents/decide-batch';
import { processDocument } from '@/server/use-cases/documents/process-document';
import type { ProcessingDependencies } from '@/server/use-cases/documents/process-document';
import { assignPaymentMethod } from '@/server/use-cases/documents/assign-payment-method';
import { payStatement } from '@/server/use-cases/documents/pay-statement';
import { pendingBatch } from '@/server/use-cases/documents/pending-batch';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';
import type { AiResponse } from '@/server/ports/ai-client';

const A = 'aa888888-8888-4888-8888-888888888888';
const ACCOUNT = 'ca888888-0000-4000-8000-000000000001';
const CARD = 'ca888888-0000-4000-8000-000000000002';
const DOC = 'da888888-0000-4000-8000-000000000001';
const CLAIMS = { sub: A, role: 'authenticated' as const };
let admin: DbConnection;
let executor: PostgresDbTransactionExecutor;
let dep: ProcessingDependencies;
let confirmation: Parameters<typeof decideBatch>[0]['confirmation'];
const clock = new SaoPauloClock(() => new Date('2099-03-01T12:00:00Z'));

const line = (date: string, description: string, amount: string, installment: string | null = null) => ({ date_text: date, description, amount_text: amount, direction: 'debit', kind: 'charge', installment_text: installment, category: null });
const statement = {
  document_type: 'card_statement', issuer_text: 'Banco', closing_text: '03/03/2099', due_date_text: '10/03/2099', total_text: '150,00', warnings: [],
  lines: [line('20/02', 'MERCADO', '50,00'), line('05/01', 'LOJA PARC 03/10', '100,00', '03/10')],
};
const response = (body: unknown): AiResponse => ({
  blocks: [{ type: 'text', text: JSON.stringify(body) }], stopped: 'end', model: 'claude-sonnet-5-5', tokens: 10, usage: { input: 6, output: 4, cacheWrite: 0, cacheReading: 0 }, costMicroUsd: 321,
});

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  executor = new PostgresDbTransactionExecutor(createConnection(url, 6));
  await admin`insert into auth.users (id, email) values (${A}, 'aa8@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${A}, 'Conta A', 'checking')`;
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
  await executor.withUserDbTransaction(CLAIMS, (tx) => documents.insert(tx, { id: DOC, path: `${A}/${DOC}`, mime: 'application/pdf', bytes: 20, sha256: 'c'.repeat(64), deleteAt: new Date('2099-03-08T12:00:00Z') }), { write: true });
});
afterAll(async () => {
  await admin.end();
});

describe('card statement with no card registered (integration, fake AI)', () => {
  it('reads, registers the card from it, resumes the review, confirms the plan and records it as paid', async () => {
    const read = await processDocument(dep, CLAIMS, 'token', { documentId: DOC, paymentMethodId: null });
    if (read.type !== 'batch') throw new Error(read.type);
    expect(read.card).toEqual({ name: 'Banco', closingDay: 3, dueDay: 10 });

    await admin`insert into app.cards (id, user_id, name, closing_day, due_day, payment_account_id) values (${CARD}, ${A}, 'Banco', 3, 10, ${ACCOUNT})`;
    const shared = { executor, batches: dep.batches, snapshot: dep.proposals.snapshot };
    const assigned = await assignPaymentMethod(shared, CLAIMS, read.batchId, CARD);
    expect(assigned).toMatchObject({ type: 'batch', items: [{ status: 'pending' }, { status: 'pending' }] });
    expect((await pendingBatch(shared, CLAIMS))?.batchId).toBe(read.batchId);

    expect(await decideBatch({ executor, batches: dep.batches, discrepancies: new DiscrepanciesRepositoryDrizzle(), confirmation, clock }, CLAIMS, read.batchId, { mode: 'all' })).toMatchObject({ confirmed: 2 });
    expect(await pendingBatch(shared, CLAIMS)).toBeNull();
    const months = await admin<{ n: number; m: string }[]>`select number::int as n, reference_month::text as m from app.installments where user_id = ${A} and total = 10 order by number`;
    expect(months).toHaveLength(8);
    expect(months[0]?.m.slice(0, 7)).toBe('2099-03');

    const pay = { ...shared, proposals: dep.proposals, confirmation };
    expect(await payStatement(pay, CLAIMS, read.batchId, '2099-03-01' as never)).toEqual({ type: 'invalid_date' });
    expect(await payStatement(pay, CLAIMS, read.batchId, '2099-03-15' as never)).toEqual({ type: 'scheduled' });
    const [payment] = await admin<{ d: string }[]>`select date::text as d from app.transactions where user_id = ${A} and type = 'statement_payment'`;
    expect(payment?.d).toBe('2099-03-15');
    expect(await payStatement(pay, CLAIMS, read.batchId)).toEqual({ type: 'nothing_to_pay' });
  });
});
