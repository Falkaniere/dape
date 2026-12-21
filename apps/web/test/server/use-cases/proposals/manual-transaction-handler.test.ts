import { describe, expect, it } from 'vitest';
import { handleManualTransaction } from '@/server/use-cases/proposals/manual-transaction-handler';
import type { ProposalsHandlerDependencies } from '@/server/use-cases/proposals/proposals-handler';
import type { Tx } from '@/server/ports/db-transaction-executor';

const KEY = '01890000-0000-7000-8000-000000000001';
const REPLACED = 'd0000000-0000-4000-8000-000000000001';
const ACCOUNT = 'c0000000-0000-4000-8000-000000000001';
const good = { authorization: 'Bearer bom', cookies: {} };
const body = (over = {}) => ({
  idempotency_key: KEY, type: 'expense', amount_text: '84,90', description: 'Mercado', date_text: null, payment_method_id: ACCOUNT, destination_id: null,
  installments_text: null, interest_text: null, category: null, reversed_transaction_id: null, link_id: null, nickname_counterpart: null, ...over,
});

function build(replaced: 'pending' | 'confirmed' | null = null) {
  const idem = new Map<string, { status: number; resourceId: string | null }>();
  const events: string[] = [];
  let transactions = 0;
  let n = 0;
  const discarded: string[] = [];
  const stored = new Map<string, never>();
  if (replaced !== null) stored.set(REPLACED, { id: REPLACED, status: replaced, data: {}, missingFields: [], transactionId: null } as never);
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (t: Tx) => Promise<unknown>) => fn({} as Tx) },
    verifier: { verify: async (t: string) => { if (t !== 'bom') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' }; } },
    operation: {
      findIdempotency: async (_t: Tx, k: string) => idem.get(k) ?? null,
      recordIdempotency: async (_t: Tx, k: string, _r: string, s: number, id: string | null) => void idem.set(k, { status: s, resourceId: id }),
      recordEvent: async (_t: Tx, a: string) => void events.push(a),
    },
    proposals: {
      insert: async (_t: Tx, p: { id: string }) => void stored.set(p.id, { id: p.id, status: 'pending', data: (p as never as { data: never }).data, missingFields: (p as never as { missingFields: never }).missingFields, transactionId: null } as never),
      lock: async (_t: Tx, id: string) => stored.get(id) ?? null,
      markConfirmed: async () => undefined, siblingReceivables: async (_t: Tx, id: string) => (id === REPLACED ? [{ id: 'sibling', data: {} }] : []),
      discard: async (_t: Tx, ids: string[]) => void discarded.push(...ids),
    },
    transactions: { insert: async () => void transactions++, undo: async () => 'undone', findOrCreateCounterpart: async () => 't', insertReceivable: async () => undefined },
    snapshot: { load: async () => ({ dataVersion: 1, snapshot: { accounts: [{ id: ACCOUNT, name: 'Itaú', type: 'checking', inCash: true, inPosition: true }], cards: [], reportedBalances: [], statements: [], transactions: [], installments: [], bills: [], incomes: [], receivables: [], debts: [] } }) },
    clock: { today: () => '2027-01-05', now: () => new Date() },
    ids: () => `id-${++n}`,
  } as unknown as ProposalsHandlerDependencies;
  return { dep, events, discarded, total: () => transactions };
}

describe('handleManualTransaction', () => {
  it('without a session → 401', async () => {
    expect((await handleManualTransaction(build().dep, { body: body(), credentials: { authorization: null, cookies: {} }, headerKey: null })).status).toBe(401);
  });
  it('creates with 201, records the event and idempotency', async () => {
    const m = build();
    const r = await handleManualTransaction(m.dep, { body: body(), credentials: good, headerKey: null });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ summary: 'R$ 84,90 · Mercado · hoje · Itaú' });
    expect(m.events).toEqual(['create']);
  });
  it('double click (same key) creates 1 transaction', async () => {
    const m = build();
    const a = await handleManualTransaction(m.dep, { body: body(), credentials: good, headerKey: null });
    const b = await handleManualTransaction(m.dep, { body: body(), credentials: good, headerKey: null });
    expect(b.status).toBe(200);
    expect((b.body as { transaction_id: string }).transaction_id).toBe((a.body as { transaction_id: string }).transaction_id);
    expect(m.total()).toBe(1);
  });
  it('a correction discards the replaced proposal and the receivables tied to it', async () => {
    const m = build('pending');
    const r = await handleManualTransaction(m.dep, { body: body({ replaces_proposal_id: REPLACED }), credentials: good, headerKey: null });
    expect(r.status).toBe(201);
    expect(m.discarded).toEqual([REPLACED, 'sibling']);
  });
  it.each(['confirmed', null] as const)('correcting a proposal that is %s creates nothing', async (status) => {
    const m = build(status);
    const r = await handleManualTransaction(m.dep, { body: body({ replaces_proposal_id: REPLACED }), credentials: good, headerKey: null });
    expect(r).toMatchObject({ status: 409, body: { error: { field: 'replaces_proposal_id' } } });
    expect(m.total()).toBe(0);
    expect(m.discarded).toEqual([]);
  });
  it('a correction that still misses data keeps the original proposal', async () => {
    const m = build('pending');
    expect((await handleManualTransaction(m.dep, { body: body({ replaces_proposal_id: REPLACED, amount_text: 'uns 80' }), credentials: good, headerKey: null })).status).toBe(422);
    expect(m.discarded).toEqual([]);
  });
  it('missing data → 422 with the questions', async () => {
    const r = await handleManualTransaction(build().dep, { body: body({ amount_text: 'uns 80' }), credentials: good, headerKey: null });
    expect(r.status).toBe(422);
    expect(JSON.stringify(r.body)).toContain('valor exato');
  });
  it('a body with an owner field is rejected', async () => {
    const r = await handleManualTransaction(build().dep, { body: body({ user_id: ACCOUNT }), credentials: good, headerKey: null });
    expect(r).toMatchObject({ status: 422, body: { error: { field: 'user_id' } } });
  });
  it('without an idempotency key → 422', async () => {
    const withoutKey: Record<string, unknown> = body();
    delete withoutKey['idempotency_key'];
    expect((await handleManualTransaction(build().dep, { body: withoutKey, credentials: good, headerKey: null })).status).toBe(422);
  });
});
