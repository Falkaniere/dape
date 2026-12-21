import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { ConnectionDb } from '@/server/adapters/db/connection';
import { ExecutorTransactionalPostgres } from '@/server/adapters/db/with-user-transaction';
import { RepositoryDocumentsSql } from '@/server/adapters/db/repository-documents-sql';
import { RepositoryExportSql } from '@/server/adapters/db/repository-export-sql';
import { RepositoryEntriesDrizzle } from '@/server/adapters/db/repository-entries-drizzle';
import { RepositoryOperationSql } from '@/server/adapters/db/repository-operation-sql';
import { RepositoryProposalsDrizzle } from '@/server/adapters/db/repository-proposals-drizzle';
import { RepositorySnapshotDrizzle } from '@/server/adapters/db/repository-snapshot-drizzle';
import { RepositoryUsageAiSql } from '@/server/adapters/db/repository-usage-ai-sql';
import { RepositoryChatsSql } from '@/server/adapters/db/repository-chats-sql';
import { entriesExportCsv, exportJson } from '@/server/use-cases/account/export-data';
import { deleteAccount } from '@/server/use-cases/account/delete-account';
import { fixUsage, reserveUsage } from '@/server/use-cases/ai/usage-control';
import { confirmProposal } from '@/server/use-cases/proposals/confirm-proposal';
import { createProposal } from '@/server/use-cases/proposals/create-proposal';
import { newId } from '@/server/infra/ids';
import { ClockSaoPaulo } from '@/server/infra/clock-sao-paulo';

const A = 'ab777777-7777-4777-8777-777777777777';
const B = 'bb777777-7777-4777-8777-777777777777';
const ACCOUNT_A = 'ca777777-0000-4000-8000-0000000000a1';
const CARD_A = 'ca777777-0000-4000-8000-0000000000a2';
const ACCOUNT_B = 'ca777777-0000-4000-8000-0000000000b1';
let admin: ConnectionDb;
let executor: ExecutorTransactionalPostgres;
const clock = new ClockSaoPaulo(() => new Date('2099-03-01T12:00:00Z'));
const snapshot = new RepositorySnapshotDrizzle();
const proposals = new RepositoryProposalsDrizzle();
const claims = (sub: string) => ({ sub, role: 'authenticated' as const });
const exportValue = { executor: undefined as unknown as ExecutorTransactionalPostgres, exportValue: new RepositoryExportSql(), clock };

async function seed(sub: string, method: string, card: string | null, description: string) {
  const usage = new RepositoryUsageAiSql();
  const confirmation = { proposals, entries: new RepositoryEntriesDrizzle(), snapshot, clock, ids: newId };
  await executor.withUserTransaction(claims(sub), async (tx) => {
    const input = (m: string, installments: string | null) => ({
      type: 'expense' as const, value_text: '100', description, date_text: 'hoje', method_id: m, destination_id: null, installments_text: installments,
      interest_text: null, category: null, reverses_entry_id: null, link_id: null, counterparty_nickname: null,
    });
    const p1 = await createProposal({ repo: proposals, snapshot, clock, ids: newId }, tx, input(method, null), 'manual');
    await confirmProposal(confirmation, tx, p1.proposal_id, { confirmAnyway: true });
    if (card) {
      const p2 = await createProposal({ repo: proposals, snapshot, clock, ids: newId }, tx, { ...input(card, '3x'), description: `${description} parcelado` }, 'manual');
      await confirmProposal(confirmation, tx, p2.proposal_id, { confirmAnyway: true });
    }
    await new RepositoryOperationSql().recordEvent(tx, 'test', 'account', null);
    await usage.acceptConsent(tx, 'v1');
    const reserve = await reserveUsage({ usage, clock }, tx, 500);
    if (reserve.ok) await fixUsage({ usage, clock }, tx, 500, 100, { route: 'chat', model: 'm', tokensInput: 1, tokensOutput: 1, tokensCacheWrite: 0, tokensCacheReading: 0 });
    const chats = new RepositoryChatsSql();
    const chat = await chats.chatCurrent(tx, newId());
    await chats.add(tx, { id: newId(), chatId: chat, role: 'user', text: `msg de ${description}` });
    await new RepositoryDocumentsSql().insert(tx, { id: newId(), path: `${sub}/x`, mime: 'application/pdf', bytes: 3, sha256: sub.charAt(0).repeat(64), eraseAt: new Date('2099-04-01T00:00:00Z') });
  }, { write: true });
}

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TEST'] as string;
  admin = createConnection(url, 3);
  executor = new ExecutorTransactionalPostgres(createConnection(url, 6));
  exportValue.executor = executor;
  await admin`insert into auth.users (id, email) values (${A}, 'ab7@test.dev'), (${B}, 'bb7@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT_A}, ${A}, 'Conta A', 'checking'), (${ACCOUNT_B}, ${B}, 'Conta B', 'checking')`;
  await admin`insert into app.cards (id, user_id, name, day_closing, day_due_date, account_payment_id) values (${CARD_A}, ${A}, 'Visa A', 3, 10, ${ACCOUNT_A})`;
  await admin`update app.preferences set limit_ai_monthly_microusd = 1000000 where user_id in (${A}, ${B})`;
  await seed(A, ACCOUNT_A, CARD_A, 'a-spending');
  await seed(B, ACCOUNT_B, null, 'b-spending');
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
  it('brings the user\'s entries, installments and registries, and nothing from anyone else', async () => {
    const data = JSON.parse(await join(exportJson(exportValue, claims(A)))) as { tables: Record<string, Record<string, unknown>[]> };
    const t = data.tables;
    expect(Object.keys(t)).toEqual(expect.arrayContaining(['accounts', 'cards', 'entries', 'installments', 'invoices', 'messages', 'documents', 'proposals', 'preferences']));
    expect(t['accounts']?.map((c) => c['name'])).toEqual(['Conta A']);
    expect(t['cards']?.map((c) => c['name'])).toEqual(['Visa A']);
    expect(t['entries']?.map((l) => l['description']).sort()).toEqual(['a-spending', 'a-spending parcelado']);
    expect(t['installments']).toHaveLength(3);
    const all = JSON.stringify(data);
    expect(all).not.toContain('b-spending');
    expect(all).not.toContain('Conta B');
    for (const lines of Object.values(t)) for (const l of lines) if ('user_id' in l) expect(l['user_id']).toBe(A);
  });

  it('the CSV has only the user\'s entries', async () => {
    const csv = await join(entriesExportCsv(exportValue, claims(A)));
    expect(csv.trimEnd().split('\n')).toHaveLength(3);
    expect(csv).toContain('a-spending parcelado');
    expect(csv).not.toContain('b-spending');
  });
});

describe('delete account (integration)', () => {
  const tablesWithOwner = async () => (await admin`select distinct table_name as t from information_schema.columns where table_schema = 'app' and column_name = 'user_id' order by 1`).map((r) => String(r['t']));

  it('before deleting, user A has rows in several tables (the test is not empty)', async () => {
    let com = 0;
    for (const t of await tablesWithOwner()) if ((await admin`select 1 from app.${admin(t)} where user_id = ${A} limit 1`).length > 0) com++;
    expect(com).toBeGreaterThanOrEqual(10);
  });

  it('after deleting, no row of the user exists in ANY app table (iterates the catalog); the other user stays intact', async () => {
    const removed: string[] = [];
    const result = await deleteAccount(
      {
        codes: { verify: async () => true },
        storage: { erase: async () => undefined, erasePrefix: async (p) => void removed.push(p) },
        // in the local database "auth.admin.deleteUser" is a delete on auth.users; the cascade does the rest
        users: { deleteValue: async (id) => void (await admin`delete from auth.users where id = ${id}`) },
        logger: { info: () => undefined, error: () => undefined },
      },
      { ...claims(A), email: 'ab7@test.dev' },
      { confirmation: 'excluir', code: '123456' },
    );
    expect(result).toEqual({ type: 'deleted' });
    expect(removed).toEqual([A]);

    const tables = await tablesWithOwner();
    expect(tables.length).toBeGreaterThan(15);
    const remains: string[] = [];
    for (const t of tables) if ((await admin`select 1 from app.${admin(t)} where user_id = ${A} limit 1`).length > 0) remains.push(t);
    expect(remains).toEqual([]);

    expect(await admin`select 1 from app.entries where user_id = ${B}`).toHaveLength(1);
    expect(await admin`select 1 from app.accounts where user_id = ${B}`).toHaveLength(1);
  });
});
