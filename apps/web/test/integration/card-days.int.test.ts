import { afterAll, beforeAll, expect, it } from 'vitest';
import { CardDaysRepositoryDrizzle } from '@/server/adapters/db/card-days-repository-drizzle';
import { createConnection } from '@/server/adapters/db/connection';
import type { DbConnection } from '@/server/adapters/db/connection';
import { OperationRepositorySql } from '@/server/adapters/db/operation-repository-sql';
import { SnapshotRepositoryDrizzle } from '@/server/adapters/db/snapshot-repository-drizzle';
import { PostgresDbTransactionExecutor } from '@/server/adapters/db/with-user-db-transaction';
import { newId } from '@/server/infra/ids';
import { SaoPauloClock } from '@/server/infra/sao-paulo-clock';
import { handleCorrectCardDays } from '@/server/use-cases/registry/correct-card-days';
import type { CardDaysDependencies } from '@/server/use-cases/registry/correct-card-days';

const A = 'ad888888-8888-4888-8888-888888888888';
const B = 'bd888888-8888-4888-8888-888888888888';
const [ACCOUNT, CARD, STATEMENT, PURCHASE, PRINTED, PROPOSAL] = [1, 2, 3, 4, 5, 6].map((n) => `cd888888-0000-4000-8000-00000000000${n}`) as [string, string, string, string, string, string];
let admin: DbConnection;
let dep: CardDaysDependencies;

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TESTE'] as string;
  admin = createConnection(url, 2);
  await admin`insert into auth.users (id, email) values (${A}, 'ad8@test.dev'), (${B}, 'bd8@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${ACCOUNT}, ${A}, 'Conta A', 'checking')`;
  await admin`insert into app.cards (id, user_id, name, closing_day, due_day, payment_account_id) values (${CARD}, ${A}, 'Nubank', 25, 5, ${ACCOUNT})`;
  await admin`insert into app.statements (id, user_id, card_id, reference_month, closes_at, due_at) values (${STATEMENT}, ${A}, ${CARD}, '2027-02-01', '2027-01-25', '2027-02-05')`;
  await admin.begin(async (tx) => {
    await tx`insert into app.transactions (id, user_id, type, description, amount_cents, total_amount_cents, date, card_id) values (${PURCHASE}, ${A}, 'expense', 'Mercado', 700, 700, '2027-01-08', ${CARD})`;
    await tx`insert into app.installments (user_id, transaction_id, number, total, amount_cents, statement_id, reference_month) values (${A}, ${PURCHASE}, 1, 1, 700, ${STATEMENT}, '2027-02-01')`;
    await tx`insert into app.proposals (id, user_id, data) values (${PROPOSAL}, ${A}, '{"statementMonth":"2027-02"}')`;
    await tx`insert into app.transactions (id, user_id, type, description, amount_cents, total_amount_cents, date, card_id, source, proposal_id) values (${PRINTED}, ${A}, 'expense', 'Lida da foto', 300, 300, '2027-01-08', ${CARD}, 'photo', ${PROPOSAL})`;
    await tx`insert into app.installments (user_id, transaction_id, number, total, amount_cents, statement_id, reference_month) values (${A}, ${PRINTED}, 1, 1, 300, ${STATEMENT}, '2027-02-01')`;
  });
  dep = {
    executor: new PostgresDbTransactionExecutor(createConnection(url, 4)), verifier: { verify: async (t) => ({ sub: t === 'a' ? A : B, role: 'authenticated' as const }) },
    operation: new OperationRepositorySql(), snapshot: new SnapshotRepositoryDrizzle(), cardDays: new CardDaysRepositoryDrizzle(),
    clock: new SaoPauloClock(() => new Date('2027-01-13T12:00:00Z')), ids: newId,
  };
});
afterAll(async () => {
  await admin.end();
});

const correct = (closing_day: number, due_day: number, user = 'a') => handleCorrectCardDays(dep, { body: { card_id: CARD, closing_day, due_day }, credentials: { authorization: `Bearer ${user}`, cookies: {} } });
const stored = async () => (await admin`
  select f.reference_month::text as month, f.closes_at::text as closes, f.due_at::text as due, i.reference_month::text as installment, i.amount_cents::int as amount, c.closing_day as day
  from app.installments i join app.statements f on f.id = i.statement_id join app.cards c on c.id = f.card_id where i.transaction_id = ${PURCHASE}`)[0];

it('moves the purchase to the statement of its date, and back; nobody corrects the card of another user', async () => {
  expect((await correct(10, 20, 'b')).status).toBe(404);
  expect(await correct(10, 20)).toEqual({ status: 200, body: { id: CARD, moved: 1, late: [] } });
  expect(await stored()).toEqual({ month: '2027-01-01', closes: '2027-01-10', due: '2027-01-20', installment: '2027-01-01', amount: 700, day: 10 });
  expect(await admin`select reference_month::text as month from app.installments where transaction_id = ${PRINTED}`).toEqual([{ month: '2027-02-01' }]);
  expect((await correct(25, 5)).body).toEqual({ id: CARD, moved: 1, late: [] });
  expect(await stored()).toEqual({ month: '2027-02-01', closes: '2027-01-25', due: '2027-02-05', installment: '2027-02-01', amount: 700, day: 25 });
});
