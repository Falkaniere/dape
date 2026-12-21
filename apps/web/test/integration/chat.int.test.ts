import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { ConnectionDb } from '@/server/adapters/db/connection';
import { ExecutorTransactionalPostgres } from '@/server/adapters/db/with-user-transaction';
import { RepositoryChatsSql } from '@/server/adapters/db/repository-chats-sql';
import { RepositoryEntriesDrizzle } from '@/server/adapters/db/repository-entries-drizzle';
import { RepositoryOperationSql } from '@/server/adapters/db/repository-operation-sql';
import { RepositoryPreferencesDrizzle } from '@/server/adapters/db/repository-preferences-drizzle';
import { RepositoryProposalsDrizzle } from '@/server/adapters/db/repository-proposals-drizzle';
import { RepositorySnapshotDrizzle } from '@/server/adapters/db/repository-snapshot-drizzle';
import { RepositoryUsageAiSql } from '@/server/adapters/db/repository-usage-ai-sql';
import { handleConfirmation } from '@/server/use-cases/proposals/gate-proposals';
import type { ProposalsGateDependencies } from '@/server/use-cases/proposals/gate-proposals';
import { newId } from '@/server/infra/ids';
import { ClockSaoPaulo } from '@/server/infra/clock-sao-paulo';
import { chat } from '@/server/ai/orchestrator';
import type { ChatDependencies } from '@/server/ai/orchestrator';
import type { ClientAi, ResponseAi } from '@/server/ports/client-ai';

const A = 'a8888888-8888-4888-8888-888888888888';
const Account = 'c8888888-0000-4000-8000-000000000001';
const CLAIMS = { sub: A, role: 'authenticated' as const };
let admin: ConnectionDb;
let executor: ExecutorTransactionalPostgres;
let deps: ChatDependencies;
let proposals: ProposalsGateDependencies;

const Usage = { input: 100, output: 20, cacheWrite: 0, cacheReading: 0 };
const response = (blocks: ResponseAi['blocks'], stopped: ResponseAi['stopped']): ResponseAi => ({ blocks, stopped, model: 'claude-haiku-5-5', tokens: 120, usage: Usage, costMicroUsd: 7 });
const marketAi = (): ClientAi => {
  let call = 0;
  return {
    chat: async () =>
      call++ === 0
        ? response([{ type: 'tool_use', id: 't1', name: 'propose_entry', input: {
            type: 'expense', value_text: '84,90', description: 'Mercado', date_text: null, method_id: Account, destination_id: null, installments_text: null,
            interest_text: null, category: null, reverses_entry_id: null, link_id: null, counterparty_nickname: null } }], 'tool_use')
        : response([{ type: 'text', text: 'Anotei Mercado de R$ 84,90 na Conta A. Está certo?' }], 'end'),
  };
};

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TEST'] as string;
  admin = createConnection(url, 2);
  executor = new ExecutorTransactionalPostgres(createConnection(url, 6));
  await admin`insert into auth.users (id, email) values (${A}, 'a8@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${Account}, ${A}, 'Conta A', 'checking')`;
  await admin`update app.preferences set limit_ai_monthly_microusd = 1000000 where user_id = ${A}`;
  const clock = new ClockSaoPaulo(() => new Date('2027-01-05T12:00:00Z'));
  const snapshot = new RepositorySnapshotDrizzle();
  const preferences = new RepositoryPreferencesDrizzle();
  const repoProposals = new RepositoryProposalsDrizzle();
  const usage = new RepositoryUsageAiSql();
  deps = {
    executor, ai: marketAi(), chats: new RepositoryChatsSql(), usage: { usage, clock }, ids: newId,
    tools: { map: { snapshot, preferences, clock }, proposals: { repo: repoProposals, snapshot, clock, ids: newId } },
  };
  proposals = {
    executor, verifier: { verify: async () => CLAIMS }, operation: new RepositoryOperationSql(), proposals: repoProposals,
    entries: new RepositoryEntriesDrizzle(), snapshot, clock, ids: newId,
  };
});
afterAll(async () => {
  await admin.end();
});

const version = () => executor.withUserTransaction(CLAIMS, (tx) => proposals.snapshot.load(tx)).then((r) => r.versionData);

describe('chat (integration, fake AI)', () => {
  it('without accepting the terms: manual form and no message saved', async () => {
    const r = await chat(deps, CLAIMS, 'mercado 84,90');
    expect(r).toMatchObject({ type: 'failure', reason: 'without_consent' });
    expect(await admin`select 1 from app.messages where user_id = ${A}`).toHaveLength(0);
  });

  it('"mercado 84,90" → proposta pendente → confirmar → o Mapa muda (versao_dados +1)', async () => {
    await executor.withUserTransaction(CLAIMS, (tx) => deps.usage.usage.acceptConsent(tx, 'v1'), { write: true });
    const before = await version();
    const r = await chat(deps, CLAIMS, 'mercado 84,90');
    expect(r.type).toBe('response');
    if (r.type !== 'response') return;
    expect(r.text).toContain('R$ 84,90');
    expect(r.proposalIds).toHaveLength(1);
    expect(await version()).toBe(before); // a proposal does not affect the Map

    const [card] = await executor.withUserTransaction(CLAIMS, (tx) => deps.chats.messagesProposals(tx, [r.userIdMessage]));
    expect(card).toMatchObject({ id: r.proposalIds[0], status: 'pending' });
    expect(JSON.stringify(card?.data)).toContain('8490');

    const confirmed = await handleConfirmation(proposals, { proposalId: r.proposalIds[0] as string, body: null, credentials: { authorization: 'Bearer a', cookies: {} } });
    expect(confirmed.status).toBe(201);
    expect(await version()).toBeGreaterThan(before);

    const msgs = await admin`select role::text as p, text from app.messages where user_id = ${A} order by created_at, id`;
    expect(msgs.map((m) => m['p'])).toEqual(['user', 'assistant']);
    expect(msgs[0]?.['text']).toBe('mercado 84,90');
    const [u] = await admin`select spending_microusd::int as g, reserved_microusd::int as r from app.usage_ai_monthly where user_id = ${A}`;
    expect(u).toEqual({ g: 14, r: 0 });
  });

  it('the latest messages come back in chronological order and limited', async () => {
    const id = await executor.withUserTransaction(CLAIMS, (tx) => deps.chats.chatCurrent(tx, newId()));
    const last = await executor.withUserTransaction(CLAIMS, (tx) => deps.chats.last(tx, id, 1));
    expect(last).toHaveLength(1);
    expect(last[0]?.role).toBe('assistant');
  });
});
