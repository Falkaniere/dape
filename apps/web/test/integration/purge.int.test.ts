import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { DocumentsRepositorySql } from '@/server/adapters/db/documents-repository-sql';
import { purgeFiles } from '@/server/use-cases/documents/purge-files';
import { PurgeRepositorySql } from '@/server/privileged/purge-repository-sql';

const A = 'a9999999-9999-4999-8999-999999999999';
const B = 'b9999999-9999-4999-8999-999999999999';
const NOW = new Date('2027-03-10T12:00:00Z');
let admin: DbConnection;
const sha = (c: string) => c.repeat(64);

async function document(id: string, user: string, hash: string, deleteAt: string, extra: { deletedAt?: string } = {}) {
  await admin`insert into app.documents (id, user_id, path, mime, bytes, sha256, delete_at, deleted_at, status)
    values (${id}, ${user}, ${`${user}/${id}`}, 'application/pdf', 10, ${hash}, ${deleteAt}, ${extra.deletedAt ?? null}, ${extra.deletedAt ? 'deleted' : 'uploaded'})`;
}
async function batch(id: string, user: string, doc: string, decidedAt: string) {
  await admin`insert into app.batches (id, user_id, document_id, source, decided_at) values (${id}, ${user}, ${doc}, 'pdf', ${decidedAt})`;
}

beforeAll(async () => {
  admin = createConnection(process.env['DATABASE_URL_TESTE'] as string, 3);
  await admin`insert into auth.users (id, email) values (${A}, 'a9@test.dev'), (${B}, 'b9@test.dev')`;
  const d = (n: number) => `d9999999-0000-4000-8000-00000000000${n}`;
  await document(d(1), A, sha('1'), '2027-03-01T00:00:00Z'); // abandonado: 7 dias passaram
  await document(d(2), A, sha('2'), '2027-03-20T00:00:00Z'); // still within the deadline
  await document(d(3), B, sha('3'), '2027-03-01T00:00:00Z', { deletedAt: '2027-03-02T00:00:00Z' }); // already deleted
  await document(d(4), B, sha('4'), '2027-03-20T00:00:00Z'); // batch decided 25 h ago
  await batch('e9999999-0000-4000-8000-000000000004', B, d(4), '2027-03-09T10:00:00Z');
  await document(d(5), B, sha('5'), '2027-03-20T00:00:00Z'); // batch decided 1 h ago
  await batch('e9999999-0000-4000-8000-000000000005', B, d(5), '2027-03-10T11:00:00Z');
});
afterAll(async () => {
  await admin.end();
});

describe('file purge (integration)', () => {
  it('only the expired: abandoned 7 days ago and batch decided more than 24 h ago', async () => {
    const repo = new PurgeRepositorySql(admin);
    const expired = await repo.expired(NOW);
    expect(expired.map((v) => v.path).sort()).toEqual([`${A}/d9999999-0000-4000-8000-000000000001`, `${B}/d9999999-0000-4000-8000-000000000004`]);
  });

  it('deletes in Storage (fake), marks deleted_at and does not repeat in the next round', async () => {
    const repo = new PurgeRepositorySql(admin);
    const deleted: string[] = [];
    const dep = { purge: repo, storage: { deleteValue: async (c: readonly string[]) => void deleted.push(...c), deletePrefix: async () => undefined } };
    expect(await purgeFiles(dep, NOW)).toEqual({ deleted: 2 });
    const lines = await admin`select id, status, deleted_at is not null as deleted from app.documents where user_id in (${A}, ${B}) order by id`;
    expect(lines.map((l) => [String(l['id']).slice(-1), l['deleted']])).toEqual([['1', true], ['2', false], ['3', true], ['4', true], ['5', false]]);
    expect(await purgeFiles(dep, NOW)).toEqual({ deleted: 0 });
    expect(deleted).toHaveLength(2);
  });

  it('the user\'s documents repository sees only their own and detects duplicates by hash', async () => {
    const executor = new PostgresDbTransactionExecutor(createConnection(process.env['DATABASE_URL_TESTE'] as string, 2));
    const docs = new DocumentsRepositorySql();
    const claimsA = { sub: A, role: 'authenticated' as const };
    expect(await executor.withUserDbTransaction(claimsA, (tx) => docs.findByHash(tx, sha('1')))).toMatchObject({ id: 'd9999999-0000-4000-8000-000000000001' });
    expect(await executor.withUserDbTransaction(claimsA, (tx) => docs.findByHash(tx, sha('3')))).toBeNull(); // belongs to B
    const newValue = { id: 'd9999999-0000-4000-8000-0000000000aa', path: `${A}/x`, mime: 'application/pdf', bytes: 5, sha256: sha('a'), deleteAt: NOW };
    expect(await executor.withUserDbTransaction(claimsA, (tx) => docs.insert(tx, newValue), { write: true })).toBe(true);
    expect(await executor.withUserDbTransaction(claimsA, (tx) => docs.insert(tx, { ...newValue, id: 'd9999999-0000-4000-8000-0000000000ab' }), { write: true })).toBe(false);
  });
});

describe('retention and usage count (integration)', () => {
  it('purgeRecords runs as service_role and returns the counters', async () => {
    const r = await new PurgeRepositorySql(admin).purgeRecords();
    expect(Object.keys(r).sort()).toEqual(['ai_usage', 'idempotency_keys', 'messages', 'proposals']);
  });

  it('deletes a message older than 90 days even when a proposal came from it, and keeps the proposal and the recent message', async () => {
    const D = 'd9999999-9999-4999-8999-999999999999';
    const conversation = 'd9999999-1111-4000-8000-000000000001';
    const old = 'd9999999-2222-4000-8000-000000000001';
    const recent = 'd9999999-2222-4000-8000-000000000002';
    await admin`insert into auth.users (id, email) values (${D}, 'd9@test.dev')`;
    await admin`insert into app.conversations (id, user_id) values (${conversation}, ${D})`;
    await admin`insert into app.messages (id, user_id, conversation_id, role, text, created_at) values
      (${old}, ${D}, ${conversation}, 'user', 'old', now() - interval '91 days'), (${recent}, ${D}, ${conversation}, 'user', 'recent', now() - interval '89 days')`;
    await admin`insert into app.proposals (user_id, message_id, data, status, created_at) values
      (${D}, ${old}, '{}', 'expired', now() - interval '91 days'), (${D}, ${recent}, '{}', 'discarded', now() - interval '89 days')`;
    await new PurgeRepositorySql(admin).purgeRecords();
    expect((await admin`select id from app.messages where user_id = ${D}`).map((m) => m['id'])).toEqual([recent]);
    expect((await admin`select message_id from app.proposals where user_id = ${D} order by created_at`).map((p) => p['message_id'])).toEqual([null, recent]);
  });

  it('usagesInLastMinute counts only the user\'s recent rows', async () => {
    const C = 'c9999999-9999-4999-8999-999999999999';
    await admin`insert into auth.users (id, email) values (${C}, 'c9@test.dev')`;
    await admin`insert into app.ai_usage (user_id, route, model, created_at) values (${C}, 'chat', 'm', now()), (${C}, 'chat', 'm', now() - interval '5 minutes')`;
    const executor = new PostgresDbTransactionExecutor(createConnection(process.env['DATABASE_URL_TESTE'] as string, 2));
    const { AiUsageRepositorySql } = await import('@/server/adapters/db/ai-usage-repository-sql');
    expect(await executor.withUserDbTransaction({ sub: C, role: 'authenticated' }, (tx) => new AiUsageRepositorySql().usagesInLastMinute(tx))).toBe(1);
  });
});
