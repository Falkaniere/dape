import { afterAll, beforeAll, expect, it } from 'vitest';
import { billTerms, referenceMonth } from '@dape/core';
import { BillChangesRepositoryDrizzle } from '@/server/adapters/db/bill-changes-repository-drizzle';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { ExportRepositorySql } from '@/server/adapters/db/export-repository-sql';
import { OperationRepositorySql } from '@/server/adapters/db/operation-repository-sql';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';
import { handleEditBill } from '@/server/use-cases/bills/edit-bill';
import type { EditBillDependencies } from '@/server/use-cases/bills/edit-bill';

const A = 'ad999999-9999-4999-8999-999999999999';
const B = 'bd999999-9999-4999-8999-999999999999';
const BILL = 'cd999999-0000-4000-8000-000000000001';
const CLAIMS = { sub: A, role: 'authenticated' as const };
let admin: DbConnection;
let dep: EditBillDependencies;

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  await admin`insert into auth.users (id, email) values (${A}, 'ad9@test.dev'), (${B}, 'bd9@test.dev')`;
  await admin`insert into app.bills (id, user_id, description, amount_cents, recurrence, due_day, start_date) values (${BILL}, ${A}, 'Aluguel', 260000, 'monthly', 5, '2026-06-01')`;
  dep = {
    executor: new PostgresDbTransactionExecutor(createConnection(url, 4)), verifier: { verify: async (t) => ({ sub: t === 'a' ? A : B, role: 'authenticated' as const }) },
    operation: new OperationRepositorySql(), snapshot: new SnapshotRepositoryDrizzle(), changes: new BillChangesRepositoryDrizzle(),
    clock: new SaoPauloClock(() => new Date('2027-01-13T12:00:00Z')), ids: newId,
  };
});
afterAll(async () => {
  await admin.end();
});

const edit = (body: object, user = 'a') => handleEditBill(dep, {
  body: { idempotency_key: newId(), id: BILL, description: 'Aluguel', due_day: 5, ...body }, credentials: { authorization: `Bearer ${user}`, cookies: {} },
});
const load = () => dep.executor.withUserDbTransaction(CLAIMS, (tx) => new SnapshotRepositoryDrizzle().load(tx));

it('the last change wins from its month on, the registered amount stays, and nobody edits the bill of another user', async () => {
  const before = (await load()).dataVersion;
  expect((await edit({ amount_text: '2700', from_month: '2027-02' }, 'b')).status).toBe(404);
  expect((await edit({ amount_text: '3000', from_month: '2027-04' })).status).toBe(200);
  expect((await edit({ amount_text: '2800', from_month: '2027-03', description: 'Aluguel novo' })).status).toBe(200);

  const { snapshot, dataVersion } = await load();
  const bill = snapshot.bills[0]!;
  expect(['2027-02', '2027-03', '2027-04'].map((m) => billTerms(bill, referenceMonth(m)).amount)).toEqual([260000, 280000, 280000]);
  expect(bill).toMatchObject({ description: 'Aluguel novo', amount: 260000 });
  expect(dataVersion).toBeGreaterThan(before);
  expect(await dep.executor.withUserDbTransaction(CLAIMS, (tx) => new ExportRepositorySql().lines(tx, 'bill_changes'))).toHaveLength(2);
});
