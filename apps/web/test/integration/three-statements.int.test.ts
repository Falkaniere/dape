import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { accountToday } from '@dape/core';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { AiUsageRepositorySql } from '@/server/adapters/db/ai-usage-repository-sql';
import { BatchesRepositorySql } from '@/server/adapters/db/batches-repository-sql';
import { ConversationsRepositorySql } from '@/server/adapters/db/conversations-repository-sql';
import { DiscrepanciesRepositoryDrizzle } from '@/server/adapters/db/discrepancies-repository-drizzle';
import { DocumentsRepositorySql } from '@/server/adapters/db/documents-repository-sql';
import { ProposalsRepositoryDrizzle } from '@/server/adapters/db/proposals-repository-drizzle';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';
import { TransactionsRepositoryDrizzle } from '@/server/adapters/db/transactions-repository-drizzle';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';
import type { AiResponse } from '@/server/ports/ai-client';
import { TERMS_VERSION } from '@/server/use-cases/ai/usage-control';
import { assignPaymentMethod } from '@/server/use-cases/documents/assign-payment-method';
import { decideBatch } from '@/server/use-cases/documents/decide-batch';
import { payStatement } from '@/server/use-cases/documents/pay-statement';
import { pendingStatements } from '@/server/use-cases/documents/pending-batch';
import { processDocument } from '@/server/use-cases/documents/process-document';
import type { ProcessingDependencies } from '@/server/use-cases/documents/process-document';
import { statementsToConfirm } from '@/server/use-cases/documents/statements-to-confirm';
import { getHabits } from '@/server/use-cases/spending/get-habits';
import { announceHabits } from '@/server/use-cases/spending/announce-habits';

const A = 'aa333333-9999-4999-8999-999999999999';
const ACCOUNT = 'ca333333-0000-4000-8000-000000000001';
const CARD = 'ca333333-0000-4000-8000-000000000002';
const CLAIMS = { sub: A, role: 'authenticated' as const };
const clock = new SaoPauloClock(() => new Date('2099-03-05T12:00:00Z'));
let admin: DbConnection;
let dep: ProcessingDependencies;

const line = (date: string, description: string, amount: string, category: string | null, installment: string | null = null) =>
  ({ date_text: date, description, amount_text: amount, direction: 'debit', kind: 'charge', installment_text: installment, category });
/** The same plan in the three statements, a charge that repeats and groceries. */
const statement = (month: '01' | '02' | '03', before: string, installment: string, groceries: string) => ({
  document_type: 'card_statement', issuer_text: 'Banco', closing_text: `03/${month}/2099`, due_date_text: `10/${month}/2099`, total_text: null, warnings: [],
  lines: [line(`20/${before}`, 'MERCADO', groceries, 'mercado'), line(`05/${before}`, 'NETFLIX', '40,00', 'lazer'), line('05/11', `LOJA PARC ${installment}`, '100,00', 'compras', installment)],
});
/** Read from the newest to the oldest: the review puts them in order. */
const STATEMENTS = [statement('03', '02', '05/10', '500,00'), statement('02', '01', '04/10', '300,00'), statement('01', '12', '03/10', '400,00')];
const response = (body: unknown): AiResponse => ({
  blocks: [{ type: 'text', text: JSON.stringify(body) }], stopped: 'end', model: 'claude-sonnet-5-5', tokens: 10, usage: { input: 6, output: 4, cacheWrite: 0, cacheReading: 0 }, costMicroUsd: 321,
});
const balanceToday = async () => accountToday((await dep.executor.withUserDbTransaction(CLAIMS, (tx) => dep.proposals.snapshot.load(tx))).snapshot, ACCOUNT, clock.today());

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  const executor = new PostgresDbTransactionExecutor(createConnection(url, 6));
  await admin`insert into auth.users (id, email) values (${A}, 'aa9@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${A}, 'Conta A', 'checking')`;
  await admin`insert into app.cards (id, user_id, name, closing_day, due_day, payment_account_id) values (${CARD}, ${A}, 'Banco', 3, 10, ${ACCOUNT})`;
  await admin`insert into app.reported_balances (user_id, account_id, date, amount_cents) values (${A}, ${ACCOUNT}, '2098-12-20', 100000), (${A}, ${ACCOUNT}, '2099-03-05', 200000)`;
  await admin`update app.preferences set monthly_ai_limit_microusd = 1000000 where user_id = ${A}`;
  const usage = new AiUsageRepositorySql();
  const documents = new DocumentsRepositorySql();
  let next = 0;
  dep = {
    executor, documents, batches: new BatchesRepositorySql(), storage: { download: async () => new TextEncoder().encode('%PDF-1.4 sintético') },
    ai: { converse: async () => response(STATEMENTS[next++]) }, usage: { usage, clock },
    proposals: { repo: new ProposalsRepositoryDrizzle(), snapshot: new SnapshotRepositoryDrizzle(), clock, ids: newId }, ids: newId,
  };
  await executor.withUserDbTransaction(CLAIMS, (tx) => usage.acceptConsent(tx, TERMS_VERSION), { write: true });
  for (const i of [1, 2, 3]) {
    const id = `da333333-0000-4000-8000-00000000000${i}`;
    await executor.withUserDbTransaction(CLAIMS, (tx) => documents.insert(tx, { id, path: `${A}/${id}`, mime: 'application/pdf', bytes: 20, sha256: String(i).repeat(64), deleteAt: new Date('2099-03-12T12:00:00Z') }), { write: true });
  }
});
afterAll(async () => {
  await admin.end();
});

const CONFIRMED = { mode: 'selected', acknowledgedDuplicates: [], registryAnswers: new Map() } as const;

describe('the last 3 card statements at once (integration, fake AI)', () => {
  it('records each installment once, pays without touching the balance of today and tells the patterns', async () => {
    for (const i of [1, 2, 3]) expect((await processDocument(dep, CLAIMS, 'token', { documentId: `da333333-0000-4000-8000-00000000000${i}`, paymentMethodId: null })).type).toBe('batch');
    const shared = { executor: dep.executor, batches: dep.batches, snapshot: dep.proposals.snapshot };
    const confirmation = { proposals: new ProposalsRepositoryDrizzle(), transactions: new TransactionsRepositoryDrizzle(), snapshot: dep.proposals.snapshot, clock, ids: newId };
    const statements = await pendingStatements(shared, CLAIMS);
    expect(statements.map((s) => s.statementMonth)).toEqual(['2099-01', '2099-02', '2099-03']);

    const checked: number[] = [];
    for (const s of statements) {
      const opened = await assignPaymentMethod(shared, CLAIMS, s.batchId, CARD);
      if (opened.type !== 'batch') throw new Error(opened.type);
      const ids = opened.items.filter((i) => i.checkedByDefault).map((i) => i.proposalId);
      checked.push(ids.length);
      await decideBatch({ executor: dep.executor, batches: dep.batches, discrepancies: new DiscrepanciesRepositoryDrizzle(), confirmation, clock }, CLAIMS, s.batchId, {
        ...CONFIRMED, ids,
      });
    }
    expect(checked).toEqual([3, 2, 2]);
    const installments = await admin<{ n: number; times: number }[]>`select number::int as n, count(*)::int as times from app.installments where user_id = ${A} and total = 10 group by number order by number`;
    expect(installments).toEqual([3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ n, times: 1 })));

    const ids = statements.map((s) => s.batchId);
    const pay = { ...shared, proposals: dep.proposals, confirmation };
    const asked = await statementsToConfirm(pay, CLAIMS, ids);
    expect(asked.map((x) => [x.referenceMonth, x.amount])).toEqual([['2099-01', 54000], ['2099-02', 44000], ['2099-03', 64000]]);
    expect(await balanceToday()).toBe(200000);
    for (const x of asked) expect(await payStatement(pay, CLAIMS, x.batchId, 'due_date')).toEqual({ type: 'paid' });
    expect(await balanceToday()).toBe(200000);
    const dates = await admin<{ d: string }[]>`select date::text as d from app.transactions where user_id = ${A} and type = 'statement_payment' order by date`;
    expect(dates.map((x) => x.d)).toEqual(['2099-01-12', '2099-02-10', '2099-03-05']);
    expect(await statementsToConfirm(pay, CLAIMS, ids)).toEqual([]);

    const r = await announceHabits({ ...shared, clock, ids: newId, conversations: new ConversationsRepositorySql(), verifier: { verify: async () => CLAIMS } as never }, { body: { batch_ids: ids }, credentials: { authorization: 'Bearer x', cookies: {} } });
    expect(r.status).toBe(200);
    const [message] = await admin<{ role: string; text: string }[]>`select role::text as role, text from app.messages where user_id = ${A}`;
    expect(message?.role).toBe('system');
    expect(message?.text).toContain('Gasto típico: R$ 440 por fatura, sem contar parcelas.');
    expect(message?.text).toContain('Mercado R$ 1.200');
    expect(message?.text).toContain('NETFLIX R$ 40');
  });

  it('a photo of a statement counts as read, and older statements sent after a newer one do not double its installments', async () => {
    const B = 'ab333333-9999-4999-8999-99999999999b';
    const [account, card] = ['ca333333-0000-4000-8000-00000000000b', 'ca333333-0000-4000-8000-00000000000c'];
    const claims = { sub: B, role: 'authenticated' as const };
    await admin`insert into auth.users (id, email) values (${B}, 'aa9b@test.dev')`;
    await admin`insert into app.accounts (id, user_id, name, type) values (${account}, ${B}, 'Conta B', 'checking')`;
    await admin`insert into app.cards (id, user_id, name, closing_day, due_day, payment_account_id) values (${card}, ${B}, 'Banco', 3, 10, ${account})`;
    await admin`update app.preferences set monthly_ai_limit_microusd = 1000000 where user_id = ${B}`;
    await dep.executor.withUserDbTransaction(claims, (tx) => new AiUsageRepositorySql().acceptConsent(tx, TERMS_VERSION), { write: true });
    const shared = { executor: dep.executor, batches: dep.batches, snapshot: dep.proposals.snapshot };
    const confirmation = { proposals: new ProposalsRepositoryDrizzle(), transactions: new TransactionsRepositoryDrizzle(), snapshot: dep.proposals.snapshot, clock, ids: newId };
    // March first, then January, then February.
    for (const [i, statementRead] of [STATEMENTS[0], STATEMENTS[2], STATEMENTS[1]].entries()) {
      const id = `da333333-0000-4000-8000-0000000000b${i}`;
      await dep.executor.withUserDbTransaction(claims, (tx) => dep.documents.insert(tx, { id, path: `${B}/${id}`, mime: 'image/jpeg', bytes: 20, sha256: String(i + 4).repeat(64), deleteAt: new Date('2099-03-12T12:00:00Z') }), { write: true });
      const read = await processDocument({ ...dep, ai: { converse: async () => response(statementRead) } }, claims, 'token', { documentId: id, paymentMethodId: null });
      if (read.type !== 'batch') throw new Error(read.type);
      const opened = await assignPaymentMethod(shared, claims, read.batchId, card);
      if (opened.type !== 'batch') throw new Error(opened.type);
      const ids = opened.items.filter((x) => x.checkedByDefault).map((x) => x.proposalId);
      expect(await decideBatch({ executor: dep.executor, batches: dep.batches, discrepancies: new DiscrepanciesRepositoryDrizzle(), confirmation, clock }, claims, read.batchId, { ...CONFIRMED, ids })).toMatchObject({ confirmed: i === 2 ? 2 : 3 });
    }
    const installments = await admin<{ n: number; m: string }[]>`select number::int as n, to_char(reference_month, 'YYYY-MM') as m from app.installments where user_id = ${B} and total = 10 order by number`;
    expect(installments.map((x) => `${x.n}:${x.m}`)).toEqual(['3:2099-01', '4:2099-02', '5:2099-03', '6:2099-04', '7:2099-05', '8:2099-06', '9:2099-07', '10:2099-08']);
    const { snapshot } = await dep.executor.withUserDbTransaction(claims, (tx) => dep.proposals.snapshot.load(tx));
    expect(getHabits(snapshot, clock.today()).cards).toMatchObject([{ statements: 3, habits: { months: ['2099-01', '2099-02', '2099-03'] } }]);
  });
});
