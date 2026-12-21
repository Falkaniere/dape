import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { TransactionsRepositoryDrizzle } from '@/server/adapters/db/transactions-repository-drizzle';
import { OperationRepositorySql } from '@/server/adapters/db/operation-repository-sql';
import { PreferencesRepositoryDrizzle } from '@/server/adapters/db/preferences-repository-drizzle';
import { ProposalsRepositoryDrizzle } from '@/server/adapters/db/proposals-repository-drizzle';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';
import { handleManualTransaction } from '@/server/use-cases/proposals/manual-transaction-handler';
import { handleMap } from '@/server/use-cases/map-handler';
import { saveMapPreferences } from '@/server/use-cases/save-map-preferences';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';

const A = 'a6666666-6666-4666-8666-666666666666';
const ACCOUNT = 'c6666666-0000-4000-8000-000000000001';
let admin: DbConnection;
const cred = { authorization: 'Bearer a', cookies: {} };
const q = (s = '') => new URLSearchParams(s);

let map: Parameters<typeof handleMap>[0];
let manual: Parameters<typeof handleManualTransaction>[0];
let prefs: Parameters<typeof saveMapPreferences>[0];

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  await admin`insert into auth.users (id, email) values (${A}, 'a6@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${A}, 'Conta', 'checking')`;
  await admin`insert into app.reported_balances (user_id, account_id, date, amount_cents) values (${A}, ${ACCOUNT}, '2027-01-04', 100000)`;
  const executor = new PostgresDbTransactionExecutor(createConnection(url, 5));
  const verifier = { verify: async () => ({ sub: A, role: 'authenticated' as const }) };
  const clock = new SaoPauloClock(() => new Date('2027-01-05T15:00:00Z'));
  const snapshot = new SnapshotRepositoryDrizzle();
  const preferences = new PreferencesRepositoryDrizzle();
  const operation = new OperationRepositorySql();
  map = { executor, verifier, clock, snapshot, preferences };
  manual = { executor, verifier, operation, clock, ids: newId, snapshot, proposals: new ProposalsRepositoryDrizzle(), transactions: new TransactionsRepositoryDrizzle() };
  prefs = { executor, verifier, operation, preferences };
});
afterAll(async () => {
  await admin.end();
});

describe('GET /api/map (integration)', () => {
  it('304 when nothing changed; 200 with a new ETag after confirming a transaction; a new preference changes the ETag', async () => {
    const a = await handleMap(map, { query: q('dailySpending=1000'), credentials: cred, ifNoneMatch: null });
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ projection: { type: 'complete' } });
    const igual = await handleMap(map, { query: q('dailySpending=1000'), credentials: cred, ifNoneMatch: a.etag ?? null });
    expect(igual.status).toBe(304);

    const created = await handleManualTransaction(manual, {
      body: { idempotency_key: newId(), type: 'expense', amount_text: '50', description: 'Mercado', date_text: null, payment_method_id: ACCOUNT, destination_id: null, installments_text: null, interest_text: null, category: null, reversed_transaction_id: null, link_id: null, nickname_counterpart: null },
      credentials: cred, headerKey: null,
    });
    expect(created.status).toBe(201);
    const after = await handleMap(map, { query: q('dailySpending=1000'), credentials: cred, ifNoneMatch: a.etag ?? null });
    expect(after.status).toBe(200);
    expect(after.etag).not.toBe(a.etag);

    const saved = await saveMapPreferences(prefs, { body: { idempotency_key: newId(), daily_spending_text: '12' }, credentials: cred });
    expect(saved.status).toBe(200);
    const withPref = await handleMap(map, { query: q(), credentials: cred, ifNoneMatch: after.etag ?? null });
    expect(withPref.status).toBe(200);
    expect((withPref.body as { dailySpending: number }).dailySpending).toBe(1200);
  });
});
