import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TERMS_VERSION } from '@/server/use-cases/ai/usage-control';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { ConversationsRepositorySql } from '@/server/adapters/db/conversations-repository-sql';
import { TransactionsRepositoryDrizzle } from '@/server/adapters/db/transactions-repository-drizzle';
import { OperationRepositorySql } from '@/server/adapters/db/operation-repository-sql';
import { CategoryCeilingsRepositoryDrizzle } from '@/server/adapters/db/category-ceilings-repository-drizzle';
import { ProposalsRepositoryDrizzle } from '@/server/adapters/db/proposals-repository-drizzle';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';
import { AiUsageRepositorySql } from '@/server/adapters/db/ai-usage-repository-sql';
import { handleConfirmation } from '@/server/use-cases/proposals/proposals-handler';
import type { ProposalsHandlerDependencies } from '@/server/use-cases/proposals/proposals-handler';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';
import { converse } from '@/server/ai/orchestrator';
import type { ChatDependencies } from '@/server/ai/orchestrator';
import type { AiClient, AiResponse } from '@/server/ports/ai-client';

const A = 'a8888888-8888-4888-8888-888888888888';
const ACCOUNT = 'c8888888-0000-4000-8000-000000000001';
const CLAIMS = { sub: A, role: 'authenticated' as const };
let admin: DbConnection;
let executor: PostgresDbTransactionExecutor;
let chat: ChatDependencies;
let proposals: ProposalsHandlerDependencies;

const USAGE = { input: 100, output: 20, cacheWrite: 0, cacheReading: 0 };
const response = (blocks: AiResponse['blocks'], stopped: AiResponse['stopped']): AiResponse => ({ blocks, stopped, model: 'claude-haiku-5-5', tokens: 120, usage: USAGE, costMicroUsd: 7 });
const groceryAi = (): AiClient => {
  let call = 0;
  return {
    converse: async () =>
      call++ === 0
        ? response([{ type: 'tool_use', id: 't1', name: 'propose_transaction', input: {
            type: 'expense', amount_text: '84,90', description: 'Mercado', date_text: null, payment_method_id: ACCOUNT, destination_id: null, installments_text: null,
            interest_text: null, category: null, reversed_transaction_id: null, link_id: null, nickname_counterpart: null } }], 'tool_use')
        : response([{ type: 'text', text: 'Anotei Mercado de R$ 84,90 na Conta A. Está certo?' }], 'end'),
  };
};

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  executor = new PostgresDbTransactionExecutor(createConnection(url, 6));
  await admin`insert into auth.users (id, email) values (${A}, 'a8@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${A}, 'Conta A', 'checking')`;
  await admin`update app.preferences set monthly_ai_limit_microusd = 1000000 where user_id = ${A}`;
  const clock = new SaoPauloClock(() => new Date('2027-01-05T12:00:00Z'));
  const snapshot = new SnapshotRepositoryDrizzle();
  const repoProposals = new ProposalsRepositoryDrizzle();
  const usage = new AiUsageRepositorySql();
  chat = {
    executor, ai: groceryAi(), conversations: new ConversationsRepositorySql(), usage: { usage, clock }, ids: newId,
    tools: { numbers: { snapshot, ceilings: new CategoryCeilingsRepositoryDrizzle(), clock }, proposals: { repo: repoProposals, snapshot, clock, ids: newId } },
  };
  proposals = {
    executor, verifier: { verify: async () => CLAIMS }, operation: new OperationRepositorySql(), proposals: repoProposals,
    transactions: new TransactionsRepositoryDrizzle(), snapshot, clock, ids: newId,
  };
});
afterAll(async () => {
  await admin.end();
});

const version = () => executor.withUserDbTransaction(CLAIMS, (tx) => proposals.snapshot.load(tx)).then((r) => r.dataVersion);

describe('chat (integration, fake AI)', () => {
  it('without accepting the terms: manual form and no message stored', async () => {
    const r = await converse(chat, CLAIMS, 'mercado 84,90');
    expect(r).toMatchObject({ type: 'failure', reason: 'no_consent' });
    expect(await admin`select 1 from app.messages where user_id = ${A}`).toHaveLength(0);
  });

  it('"mercado 84,90" → proposta pendente → confirmar → o Mapa muda (versao_dados +1)', async () => {
    await executor.withUserDbTransaction(CLAIMS, (tx) => chat.usage.usage.acceptConsent(tx, TERMS_VERSION), { write: true });
    const before = await version();
    const r = await converse(chat, CLAIMS, 'mercado 84,90');
    expect(r.type).toBe('response');
    if (r.type !== 'response') return;
    expect(r.text).toContain('R$ 84,90');
    expect(r.proposalIds).toHaveLength(1);
    expect(await version()).toBe(before); // a proposal does not affect the Map

    const [card] = await executor.withUserDbTransaction(CLAIMS, (tx) => chat.conversations.messagesProposals(tx, [r.userMessageId]));
    expect(card?.missingFields).toEqual([]);
    expect(card).toMatchObject({ id: r.proposalIds[0], status: 'pending' });
    expect(JSON.stringify(card?.data)).toContain('8490');

    const confirmed = await handleConfirmation(proposals, { proposalId: r.proposalIds[0] as string, body: { category: 'lazer' }, credentials: { authorization: 'Bearer a', cookies: {} } });
    expect(confirmed.status).toBe(201);
    const [after] = await executor.withUserDbTransaction(CLAIMS, (tx) => chat.conversations.messagesProposals(tx, [r.userMessageId]));
    expect(after).toMatchObject({ status: 'confirmed', data: { category: 'lazer', amount: 8490 } });
    expect(await version()).toBeGreaterThan(before);

    const msgs = await admin`select role::text as p, text from app.messages where user_id = ${A} order by created_at, id`;
    expect(msgs.map((m) => m['p'])).toEqual(['user', 'assistant']);
    expect(msgs[0]?.['text']).toBe('mercado 84,90');
    const [u] = await admin`select spending_microusd::int as g, reserved_microusd::int as r from app.ai_usage_monthly where user_id = ${A}`;
    expect(u).toEqual({ g: 14, r: 0 });
  });

  it('the last messages come back in chronological order and limited', async () => {
    const id = await executor.withUserDbTransaction(CLAIMS, (tx) => chat.conversations.currentConversation(tx, newId()));
    const last = await executor.withUserDbTransaction(CLAIMS, (tx) => chat.conversations.last(tx, id, 1));
    expect(last).toHaveLength(1);
    expect(last[0]?.role).toBe('assistant');
  });
});
