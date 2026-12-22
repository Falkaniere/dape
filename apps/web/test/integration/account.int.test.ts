import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { DocumentsRepositorySql } from '@/server/adapters/db/documents-repository-sql';
import { ExportRepositorySql } from '@/server/adapters/db/export-repository-sql';
import { TransactionsRepositoryDrizzle } from '@/server/adapters/db/transactions-repository-drizzle';
import { OperationRepositorySql } from '@/server/adapters/db/operation-repository-sql';
import { ProposalsRepositoryDrizzle } from '@/server/adapters/db/proposals-repository-drizzle';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';
import { AiUsageRepositorySql } from '@/server/adapters/db/ai-usage-repository-sql';
import { ConversationsRepositorySql } from '@/server/adapters/db/conversations-repository-sql';
import { exportTransactionsCsv, exportJson } from '@/server/use-cases/profile/export-data';
import { deleteProfile } from '@/server/use-cases/profile/delete-profile';
import { settleUsage, reserveUsage } from '@/server/use-cases/ai/usage-control';
import { confirmProposal } from '@/server/use-cases/proposals/confirm-proposal';
import { createProposal } from '@/server/use-cases/proposals/create-proposal';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';

const A = 'ab777777-7777-4777-8777-777777777777';
const B = 'bb777777-7777-4777-8777-777777777777';
const ACCOUNT_A = 'ca777777-0000-4000-8000-0000000000a1';
const CARD_A = 'ca777777-0000-4000-8000-0000000000a2';
const ACCOUNT_B = 'ca777777-0000-4000-8000-0000000000b1';
let admin: DbConnection;
let executor: PostgresDbTransactionExecutor;
const clock = new SaoPauloClock(() => new Date('2099-03-01T12:00:00Z'));
const snapshot = new SnapshotRepositoryDrizzle();
const proposals = new ProposalsRepositoryDrizzle();
const claims = (sub: string) => ({ sub, role: 'authenticated' as const });
const exportValue = { executor: undefined as unknown as PostgresDbTransactionExecutor, exportValue: new ExportRepositorySql(), clock };

async function seed(sub: string, paymentMethod: string, card: string | null, description: string) {
  const usage = new AiUsageRepositorySql();
  const confirmation = { proposals, transactions: new TransactionsRepositoryDrizzle(), snapshot, clock, ids: newId };
  await executor.withUserDbTransaction(claims(sub), async (tx) => {
    const input = (m: string, installments: string | null) => ({
      type: 'expense' as const, amount_text: '100', description, date_text: 'hoje', payment_method_id: m, destination_id: null, installments_text: installments,
      interest_text: null, category: null, reversed_transaction_id: null, link_id: null, nickname_counterpart: null,
    });
    const p1 = await createProposal({ repo: proposals, snapshot, clock, ids: newId }, tx, input(paymentMethod, null), 'manual');
    await confirmProposal(confirmation, tx, p1.proposal_id, { confirmAnyway: true });
    if (card) {
      const p2 = await createProposal({ repo: proposals, snapshot, clock, ids: newId }, tx, { ...input(card, '3x'), description: `${description} parcelado` }, 'manual');
      await confirmProposal(confirmation, tx, p2.proposal_id, { confirmAnyway: true });
    }
    await new OperationRepositorySql().recordEvent(tx, 'teste', 'account', null);
    await usage.acceptConsent(tx, 'v1');
    const reserve = await reserveUsage({ usage, clock }, tx, 500);
    if (reserve.ok) await settleUsage({ usage, clock }, tx, 500, 100, { route: 'chat', model: 'm', tokensInput: 1, tokensOutput: 1, tokensCacheWrite: 0, tokensCacheRead: 0 });
    const conversations = new ConversationsRepositorySql();
    const conversation = await conversations.currentConversation(tx, newId());
    await conversations.add(tx, { id: newId(), conversationId: conversation, role: 'user', text: `msg de ${description}` });
    await new DocumentsRepositorySql().insert(tx, { id: newId(), path: `${sub}/x`, mime: 'application/pdf', bytes: 3, sha256: sub.charAt(0).repeat(64), deleteAt: new Date('2099-04-01T00:00:00Z') });
  }, { write: true });
}

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 3);
  executor = new PostgresDbTransactionExecutor(createConnection(url, 6));
  exportValue.executor = executor;
  await admin`insert into auth.users (id, email) values (${A}, 'ab7@test.dev'), (${B}, 'bb7@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT_A}, ${A}, 'Conta A', 'checking'), (${ACCOUNT_B}, ${B}, 'Conta B', 'checking')`;
  await admin`insert into app.cards (id, user_id, name, closing_day, due_day, payment_account_id) values (${CARD_A}, ${A}, 'Visa A', 3, 10, ${ACCOUNT_A})`;
  await admin`update app.preferences set monthly_ai_limit_microusd = 1000000 where user_id in (${A}, ${B})`;
  await seed(A, ACCOUNT_A, CARD_A, 'Gasto-do-A');
  await seed(B, ACCOUNT_B, null, 'Gasto-do-B');
});
afterAll(async () => {
  await admin.end();
});

const join = async (g: AsyncGenerator<string>) => {
  let t = '';
  for await (const p of g) t += p;
  return t;
};

describe('export (integration)', () => {
  it('brings the user\'s transactions, installments and registry, and nothing from anyone else', async () => {
    const data = JSON.parse(await join(exportJson(exportValue, claims(A)))) as { tables: Record<string, Record<string, unknown>[]> };
    const t = data.tables;
    expect(Object.keys(t)).toEqual(expect.arrayContaining(['accounts', 'cards', 'transactions', 'installments', 'statements', 'messages', 'documents', 'proposals', 'preferences']));
    expect(t['accounts']?.map((c) => c['name'])).toEqual(['Conta A']);
    expect(t['cards']?.map((c) => c['name'])).toEqual(['Visa A']);
    expect(t['transactions']?.map((l) => l['description']).sort()).toEqual(['Gasto-do-A', 'Gasto-do-A parcelado']);
    expect(t['installments']).toHaveLength(3);
    const everything = JSON.stringify(data);
    expect(everything).not.toContain('Gasto-do-B');
    expect(everything).not.toContain('Conta B');
    for (const lines of Object.values(t)) for (const l of lines) if ('user_id' in l) expect(l['user_id']).toBe(A);
  });

  it('the CSV has only the user\'s transactions', async () => {
    const csv = await join(exportTransactionsCsv(exportValue, claims(A)));
    expect(csv.trimEnd().split('\n')).toHaveLength(3);
    expect(csv).toContain('Gasto-do-A parcelado');
    expect(csv).not.toContain('Gasto-do-B');
  });
});

describe('delete profile (integration)', () => {
  const ownedTables = async () => (await admin`select distinct table_name as t from information_schema.columns where table_schema = 'app' and column_name = 'user_id' order by 1`).map((r) => String(r['t']));

  it('before deleting, user A has rows in several tables (the test is not empty)', async () => {
    let withValue = 0;
    for (const t of await ownedTables()) if ((await admin`select 1 from app.${admin(t)} where user_id = ${A} limit 1`).length > 0) withValue++;
    expect(withValue).toBeGreaterThanOrEqual(10);
  });

  it('after deleting, no row of the user exists in ANY app table (iterates the catalog); the other user stays intact', async () => {
    const removed: string[] = [];
    const result = await deleteProfile(
      {
        codes: { verify: async () => true },
        storage: { deleteValue: async () => undefined, deletePrefix: async (p) => void removed.push(p) },
        // in the local database "auth.admin.deleteUser" is a delete on auth.users; the cascade does the rest
        profiles: { deleteValue: async (id) => void (await admin`delete from auth.users where id = ${id}`) },
        subscriptions: { cancelFor: async () => undefined },
        logger: { info: () => undefined, error: () => undefined },
      },
      { ...claims(A), email: 'ab7@test.dev' },
      { confirmation: 'excluir', code: '123456' },
    );
    expect(result).toEqual({ type: 'deleted' });
    expect(removed).toEqual([A]);

    const tables = await ownedTables();
    expect(tables.length).toBeGreaterThan(15);
    const leftovers: string[] = [];
    for (const t of tables) if ((await admin`select 1 from app.${admin(t)} where user_id = ${A} limit 1`).length > 0) leftovers.push(t);
    expect(leftovers).toEqual([]);

    expect(await admin`select 1 from app.transactions where user_id = ${B}`).toHaveLength(1);
    expect(await admin`select 1 from app.accounts where user_id = ${B}`).toHaveLength(1);
  });
});
