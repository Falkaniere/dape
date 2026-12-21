import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { ConnectionDb } from '@/server/adapters/db/connection';
import { ExecutorTransactionalPostgres } from '@/server/adapters/db/with-user-transaction';
import { RepositoryDocumentsSql } from '@/server/adapters/db/repository-documents-sql';
import { purgeFiles } from '@/server/use-cases/documents/purge-files';
import { RepositoryPurgeSql } from '@/server/privileged/repository-purge-sql';

const A = 'a9999999-9999-4999-8999-999999999999';
const B = 'b9999999-9999-4999-8999-999999999999';
const Now = new Date('2027-03-10T12:00:00Z');
let admin: ConnectionDb;
const sha = (c: string) => c.repeat(64);

async function document(id: string, user: string, hash: string, eraseAt: string, extra: { erasedAt?: string } = {}) {
  await admin`insert into app.documents (id, user_id, path, mime, bytes, sha256, erase_at, erased_at, status)
    values (${id}, ${user}, ${`${user}/${id}`}, 'application/pdf', 10, ${hash}, ${eraseAt}, ${extra.erasedAt ?? null}, ${extra.erasedAt ? 'erased' : 'sent'})`;
}
async function batch(id: string, user: string, doc: string, decidedAt: string) {
  await admin`insert into app.batches (id, user_id, document_id, source, decided_at) values (${id}, ${user}, ${doc}, 'pdf', ${decidedAt})`;
}

beforeAll(async () => {
  admin = createConnection(process.env['DATABASE_URL_TEST'] as string, 3);
  await admin`insert into auth.users (id, email) values (${A}, 'a9@test.dev'), (${B}, 'b9@test.dev')`;
  const d = (n: number) => `d9999999-0000-4000-8000-00000000000${n}`;
  await document(d(1), A, sha('1'), '2027-03-01T00:00:00Z'); // abandonado: 7 dias passaram
  await document(d(2), A, sha('2'), '2027-03-20T00:00:00Z'); // ainda no prazo
  await document(d(3), B, sha('3'), '2027-03-01T00:00:00Z', { erasedAt: '2027-03-02T00:00:00Z' }); // already erased
  await document(d(4), B, sha('4'), '2027-03-20T00:00:00Z'); // batch decided 25 h ago
  await batch('e9999999-0000-4000-8000-000000000004', B, d(4), '2027-03-09T10:00:00Z');
  await document(d(5), B, sha('5'), '2027-03-20T00:00:00Z'); // batch decided 1 h ago
  await batch('e9999999-0000-4000-8000-000000000005', B, d(5), '2027-03-10T11:00:00Z');
});
afterAll(async () => {
  await admin.end();
});

describe('file purge (integration)', () => {
  it('only the expired: abandoned 7 days ago and a batch decided more than 24 h ago', async () => {
    const repo = new RepositoryPurgeSql(admin);
    const overdue = await repo.overdue(Now);
    expect(overdue.map((v) => v.path).sort()).toEqual([`${A}/d9999999-0000-4000-8000-000000000001`, `${B}/d9999999-0000-4000-8000-000000000004`]);
  });

  it('deletes in Storage (fake), sets erased_at and does not repeat in the next round', async () => {
    const repo = new RepositoryPurgeSql(admin);
    const erased: string[] = [];
    const dep = { purge: repo, storage: { erase: async (c: readonly string[]) => void erased.push(...c), erasePrefix: async () => undefined } };
    expect(await purgeFiles(dep, Now)).toEqual({ erased: 2 });
    const lines = await admin`select id, status, erased_at is not null as erased from app.documents where user_id in (${A}, ${B}) order by id`;
    expect(lines.map((l) => [String(l['id']).slice(-1), l['erased']])).toEqual([['1', true], ['2', false], ['3', true], ['4', true], ['5', false]]);
    expect(await purgeFiles(dep, Now)).toEqual({ erased: 0 });
    expect(erased).toHaveLength(2);
  });

  it('the user\'s documents repository sees only their own and detects a duplicate by hash', async () => {
    const executor = new ExecutorTransactionalPostgres(createConnection(process.env['DATABASE_URL_TEST'] as string, 2));
    const docs = new RepositoryDocumentsSql();
    const claimsA = { sub: A, role: 'authenticated' as const };
    expect(await executor.withUserTransaction(claimsA, (tx) => docs.findByHash(tx, sha('1')))).toMatchObject({ id: 'd9999999-0000-4000-8000-000000000001' });
    expect(await executor.withUserTransaction(claimsA, (tx) => docs.findByHash(tx, sha('3')))).toBeNull(); // it is B\'s
    const newValue = { id: 'd9999999-0000-4000-8000-0000000000aa', path: `${A}/x`, mime: 'application/pdf', bytes: 5, sha256: sha('a'), eraseAt: Now };
    expect(await executor.withUserTransaction(claimsA, (tx) => docs.insert(tx, newValue), { write: true })).toBe(true);
    expect(await executor.withUserTransaction(claimsA, (tx) => docs.insert(tx, { ...newValue, id: 'd9999999-0000-4000-8000-0000000000ab' }), { write: true })).toBe(false);
  });
});

describe('retention and usage count (integration)', () => {
  it('purgeRecords runs as service_role and returns the counters', async () => {
    const r = await new RepositoryPurgeSql(admin).purgeRecords();
    expect(Object.keys(r).sort()).toEqual(['idempotency', 'messages', 'proposals', 'usage_ai']);
  });

  it('usesInLastMinute counts only the user\'s recent rows', async () => {
    const C = 'c9999999-9999-4999-8999-999999999999';
    await admin`insert into auth.users (id, email) values (${C}, 'c9@test.dev')`;
    await admin`insert into app.usage_ai (user_id, route, model, created_at) values (${C}, 'chat', 'm', now()), (${C}, 'chat', 'm', now() - interval '5 minutes')`;
    const executor = new ExecutorTransactionalPostgres(createConnection(process.env['DATABASE_URL_TEST'] as string, 2));
    const { RepositoryUsageAiSql } = await import('@/server/adapters/db/repository-usage-ai-sql');
    expect(await executor.withUserTransaction({ sub: C, role: 'authenticated' }, (tx) => new RepositoryUsageAiSql().usesInLastMinute(tx))).toBe(1);
  });
});
