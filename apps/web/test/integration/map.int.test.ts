import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { ConnectionDb } from '@/server/adapters/db/connection';
import { ExecutorTransactionalPostgres } from '@/server/adapters/db/with-user-transaction';
import { RepositoryEntriesDrizzle } from '@/server/adapters/db/repository-entries-drizzle';
import { RepositoryOperationSql } from '@/server/adapters/db/repository-operation-sql';
import { RepositoryPreferencesDrizzle } from '@/server/adapters/db/repository-preferences-drizzle';
import { RepositoryProposalsDrizzle } from '@/server/adapters/db/repository-proposals-drizzle';
import { RepositorySnapshotDrizzle } from '@/server/adapters/db/repository-snapshot-drizzle';
import { handleEntryManual } from '@/server/use-cases/proposals/gate-entry-manual';
import { handleMap } from '@/server/use-cases/gate-map';
import { mapSavePreferences } from '@/server/use-cases/map-save-preferences';
import { newId } from '@/server/infra/ids';
import { ClockSaoPaulo } from '@/server/infra/clock-sao-paulo';

const A = 'a6666666-6666-4666-8666-666666666666';
const Account = 'c6666666-0000-4000-8000-000000000001';
let admin: ConnectionDb;
const cred = { authorization: 'Bearer a', cookies: {} };
const q = (s = '') => new URLSearchParams(s);

let map: Parameters<typeof handleMap>[0];
let manual: Parameters<typeof handleEntryManual>[0];
let prefs: Parameters<typeof mapSavePreferences>[0];

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TEST'] as string;
  admin = createConnection(url, 2);
  await admin`insert into auth.users (id, email) values (${A}, 'a6@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${Account}, ${A}, 'Conta', 'checking')`;
  await admin`insert into app.balances_provided (user_id, account_id, date, value_cents) values (${A}, ${Account}, '2027-01-04', 100000)`;
  const executor = new ExecutorTransactionalPostgres(createConnection(url, 5));
  const verifier = { verify: async () => ({ sub: A, role: 'authenticated' as const }) };
  const clock = new ClockSaoPaulo(() => new Date('2027-01-05T15:00:00Z'));
  const snapshot = new RepositorySnapshotDrizzle();
  const preferences = new RepositoryPreferencesDrizzle();
  const operation = new RepositoryOperationSql();
  map = { executor, verifier, clock, snapshot, preferences };
  manual = { executor, verifier, operation, clock, ids: newId, snapshot, proposals: new RepositoryProposalsDrizzle(), entries: new RepositoryEntriesDrizzle() };
  prefs = { executor, verifier, operation, preferences };
});
afterAll(async () => {
  await admin.end();
});

describe('GET /api/map (integration)', () => {
  it('304 when nothing changed; 200 with a new ETag after confirming an entry; a new preference changes the ETag', async () => {
    const a = await handleMap(map, { query: q('spendingDaily=1000'), credentials: cred, ifNoneMatch: null });
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ projection: { type: 'complete' } });
    const equal = await handleMap(map, { query: q('spendingDaily=1000'), credentials: cred, ifNoneMatch: a.etag ?? null });
    expect(equal.status).toBe(304);

    const created = await handleEntryManual(manual, {
      body: { idempotency_key: newId(), type: 'expense', value_text: '50', description: 'Mercado', date_text: null, method_id: Account, destination_id: null, installments_text: null, interest_text: null, category: null, reverses_entry_id: null, link_id: null, counterparty_nickname: null },
      credentials: cred, headerKey: null,
    });
    expect(created.status).toBe(201);
    const after = await handleMap(map, { query: q('spendingDaily=1000'), credentials: cred, ifNoneMatch: a.etag ?? null });
    expect(after.status).toBe(200);
    expect(after.etag).not.toBe(a.etag);

    const saved = await mapSavePreferences(prefs, { body: { idempotency_key: newId(), spending_daily_text: '12' }, credentials: cred });
    expect(saved.status).toBe(200);
    const withPref = await handleMap(map, { query: q(), credentials: cred, ifNoneMatch: after.etag ?? null });
    expect(withPref.status).toBe(200);
    expect((withPref.body as { spendingDaily: number }).spendingDaily).toBe(1200);
  });
});
