import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createConnection } from '@/server/adapters/db/connection';
import type { ConnectionDb } from '@/server/adapters/db/connection';
import { ExecutorTransactionalPostgres } from '@/server/adapters/db/with-user-transaction';
import { RepositoryEntriesDrizzle } from '@/server/adapters/db/repository-entries-drizzle';
import { RepositoryOperationSql } from '@/server/adapters/db/repository-operation-sql';
import { RepositoryProposalsDrizzle } from '@/server/adapters/db/repository-proposals-drizzle';
import { RepositorySnapshotDrizzle } from '@/server/adapters/db/repository-snapshot-drizzle';
import { createProposal } from '@/server/use-cases/proposals/create-proposal';
import { handleConfirmation, handleUndo } from '@/server/use-cases/proposals/gate-proposals';
import type { ProposalsGateDependencies } from '@/server/use-cases/proposals/gate-proposals';
import { newId } from '@/server/infra/ids';
import { ClockSaoPaulo } from '@/server/infra/clock-sao-paulo';

const A = 'a5555555-5555-4555-8555-555555555555';
const B = 'b5555555-5555-4555-8555-555555555555';
const Account = 'c5555555-0000-4000-8000-000000000001';
const Card = 'c5555555-0000-4000-8000-000000000002';
let admin: ConnectionDb;
let dep: ProposalsGateDependencies;
const credA = { authorization: 'Bearer a', cookies: {} };

const input = (about: Record<string, unknown> = {}) => ({
  type: 'expense' as const, value_text: '84,90', description: 'Mercado', date_text: null, method_id: Account, destination_id: null,
  installments_text: null, interest_text: null, category: null, reverses_entry_id: null, link_id: null, counterparty_nickname: null, ...about,
});
const propose = (about: Record<string, unknown> = {}, sub = A) =>
  dep.executor.withUserTransaction({ sub, role: 'authenticated' }, (tx) => createProposal({ repo: dep.proposals, snapshot: dep.snapshot, clock: dep.clock, ids: dep.ids }, tx, input(about), 'chat'), { write: true });

beforeAll(async () => {
  const url = process.env['DATABASE_URL_TEST'] as string;
  admin = createConnection(url, 3);
  await admin`insert into auth.users (id, email) values (${A}, 'a5@test.dev'), (${B}, 'b5@test.dev')`;
  await admin`insert into app.accounts (id, user_id, name, type) values (${Account}, ${A}, 'Conta A', 'checking')`;
  await admin`insert into app.cards (id, user_id, name, day_closing, day_due_date, account_payment_id) values (${Card}, ${A}, 'Visa', 3, 10, ${Account})`;
  dep = {
    executor: new ExecutorTransactionalPostgres(createConnection(url, 8)),
    verifier: { verify: async (t) => ({ sub: t === 'a' ? A : B, role: 'authenticated' as const }) },
    operation: new RepositoryOperationSql(), proposals: new RepositoryProposalsDrizzle(), entries: new RepositoryEntriesDrizzle(),
    snapshot: new RepositorySnapshotDrizzle(), clock: new ClockSaoPaulo(() => new Date('2027-01-05T12:00:00Z')), ids: newId,
  };
});
afterAll(async () => {
  await admin.end();
});

const countEntries = async (description: string) => (await admin`select 1 from app.entries where user_id = ${A} and description = ${description} and undone_at is null`).length;

describe('confirm and undo (integration)', () => {
  it('two concurrent confirmations of the same proposal create 1 entry', async () => {
    const p = await propose({ description: 'Concorrente', value_text: '10' });
    const confirm = () => handleConfirmation(dep, { proposalId: p.proposal_id, body: null, credentials: credA });
    const [a, b] = await Promise.all([confirm(), confirm()]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(await countEntries('Concorrente')).toBe(1);
    expect(await admin`select 1 from app.events where user_id = ${A} and action = 'confirm'`).toHaveLength(1);
  });

  it('a probable duplicate → 409; with confirm_anyway → 201', async () => {
    const first = await propose({ description: 'Padaria', value_text: '12,50' });
    expect((await handleConfirmation(dep, { proposalId: first.proposal_id, body: null, credentials: credA })).status).toBe(201);
    const second = await propose({ description: 'Padaria', value_text: '12,50' });
    expect(second.suspicious_duplicate).toHaveLength(1);
    const blocked = await handleConfirmation(dep, { proposalId: second.proposal_id, body: null, credentials: credA });
    expect(blocked.status).toBe(409);
    expect(JSON.stringify(blocked.body)).toContain('Padaria');
    expect(await countEntries('Padaria')).toBe(1);
    expect((await handleConfirmation(dep, { proposalId: second.proposal_id, body: { confirm_anyway: true }, credentials: credA })).status).toBe(201);
    expect(await countEntries('Padaria')).toBe(2);
  });

  it('10x on the card: 10 installments and invoices created; undo removes from the snapshot; undo 2x → 200 and 1 event', async () => {
    const p = await propose({ description: 'TV', value_text: '1.800', method_id: Card, installments_text: '10x' });
    const r = await handleConfirmation(dep, { proposalId: p.proposal_id, body: null, credentials: credA });
    expect(r.status).toBe(201);
    const lid = (r.body as { entry_id: string }).entry_id;
    expect(await admin`select 1 from app.installments where entry_id = ${lid}`).toHaveLength(10);
    const invoices = await admin`select period::text as c from app.invoices where card_id = ${Card} order by period`;
    expect(invoices[0]?.['c']).toBe('2027-02-01');
    expect(invoices).toHaveLength(10);

    const snapshotBefore = await dep.executor.withUserTransaction({ sub: A, role: 'authenticated' }, (tx) => dep.snapshot.load(tx));
    expect(snapshotBefore.snapshot.entries.some((l) => l.id === lid)).toBe(true);
    expect((await handleUndo(dep, { entryId: lid, credentials: credA })).status).toBe(200);
    expect((await handleUndo(dep, { entryId: lid, credentials: credA })).status).toBe(200);
    const after = await dep.executor.withUserTransaction({ sub: A, role: 'authenticated' }, (tx) => dep.snapshot.load(tx));
    expect(after.snapshot.entries.some((l) => l.id === lid)).toBe(false);
    expect(after.snapshot.installments.some((x) => x.entryId === lid)).toBe(false);
    expect(await admin`select 1 from app.events where user_id = ${A} and action = 'undo' and entity_id = ${lid}`).toHaveLength(1);
    expect(after.versionData).toBeGreaterThan(snapshotBefore.versionData);
  });

  it('B neither confirms nor undoes A\'s things (404)', async () => {
    const p = await propose({ description: 'Privado', value_text: '5' });
    const credB = { authorization: 'Bearer b', cookies: {} };
    expect((await handleConfirmation(dep, { proposalId: p.proposal_id, body: null, credentials: credB })).status).toBe(404);
    const [{ id }] = (await admin`select id from app.entries where user_id = ${A} limit 1`) as unknown as [{ id: string }];
    expect((await handleUndo(dep, { entryId: id, credentials: credB })).status).toBe(404);
  });

  it('counterparty: confirming the purchase creates the counterparty and the receivable without a date', async () => {
    const p = await propose({ description: 'Presente', value_text: '200', counterparty_nickname: 'Maria' });
    await handleConfirmation(dep, { proposalId: p.proposal_id, body: null, credentials: credA });
    const lines = await admin`select t.nickname, ar.value_cents::int as value, ar.date_combined from app.receivable ar join app.counterparties t on t.id = ar.counterparty_id where ar.user_id = ${A}`;
    expect(lines).toEqual([{ nickname: 'Maria', value: 20000, date_combined: null }]);
  });
});
