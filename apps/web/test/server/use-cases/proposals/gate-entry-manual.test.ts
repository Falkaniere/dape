import { describe, expect, it } from 'vitest';
import { handleEntryManual } from '@/server/use-cases/proposals/gate-entry-manual';
import type { ProposalsGateDependencies } from '@/server/use-cases/proposals/gate-proposals';
import type { Tx } from '@/server/ports/executor-transactional';

const Key = '01890000-0000-7000-8000-000000000001';
const Account = 'c0000000-0000-4000-8000-000000000001';
const good = { authorization: 'Bearer good', cookies: {} };
const body = (about = {}) => ({
  idempotency_key: Key, type: 'expense', value_text: '84,90', description: 'Mercado', date_text: null, method_id: Account, destination_id: null,
  installments_text: null, interest_text: null, category: null, reverses_entry_id: null, link_id: null, counterparty_nickname: null, ...about,
});

function build() {
  const idem = new Map<string, { status: number; resourceId: string | null }>();
  const events: string[] = [];
  let entries = 0;
  let n = 0;
  const saved = new Map<string, never>();
  const dep = {
    executor: { withUserTransaction: async (_c: unknown, fn: (t: Tx) => Promise<unknown>) => fn({} as Tx) },
    verifier: { verify: async (t: string) => { if (t !== 'good') throw new Error('x'); return { sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated' }; } },
    operation: {
      findIdempotency: async (_t: Tx, k: string) => idem.get(k) ?? null,
      recordIdempotency: async (_t: Tx, k: string, _r: string, s: number, id: string | null) => void idem.set(k, { status: s, resourceId: id }),
      recordEvent: async (_t: Tx, a: string) => void events.push(a),
    },
    proposals: {
      insert: async (_t: Tx, p: { id: string }) => void saved.set(p.id, { id: p.id, status: 'pending', data: (p as never as { data: never }).data, fieldsMissing: (p as never as { fieldsMissing: never }).fieldsMissing, entryId: null } as never),
      block: async (_t: Tx, id: string) => saved.get(id) ?? null,
      markConfirmed: async () => undefined, siblingsReceivable: async () => [],
    },
    entries: { insert: async () => void entries++, undo: async () => 'undone', findOrCreateCounterparty: async () => 't', insertReceivable: async () => undefined },
    snapshot: { load: async () => ({ versionData: 1, snapshot: { accounts: [{ id: Account, name: 'Itaú', type: 'checking', entersInCash: true, entersInPosition: true }], cards: [], balancesProvided: [], invoices: [], entries: [], installments: [], commitments: [], incomes: [], receivable: [], debts: [] } }) },
    clock: { today: () => '2027-01-05', now: () => new Date() },
    ids: () => `id-${++n}`,
  } as unknown as ProposalsGateDependencies;
  return { dep, events, total: () => entries };
}

describe('handleEntryManual', () => {
  it('without a session → 401', async () => {
    expect((await handleEntryManual(build().dep, { body: body(), credentials: { authorization: null, cookies: {} }, headerKey: null })).status).toBe(401);
  });
  it('creates with 201, records event and idempotency', async () => {
    const m = build();
    const r = await handleEntryManual(m.dep, { body: body(), credentials: good, headerKey: null });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ summary: 'R$ 84,90 · Mercado · hoje · Itaú' });
    expect(m.events).toEqual(['create']);
  });
  it('a double click (same key) creates 1 entry', async () => {
    const m = build();
    const a = await handleEntryManual(m.dep, { body: body(), credentials: good, headerKey: null });
    const b = await handleEntryManual(m.dep, { body: body(), credentials: good, headerKey: null });
    expect(b.status).toBe(200);
    expect((b.body as { entry_id: string }).entry_id).toBe((a.body as { entry_id: string }).entry_id);
    expect(m.total()).toBe(1);
  });
  it('missing data → 422 with the questions', async () => {
    const r = await handleEntryManual(build().dep, { body: body({ value_text: 'uns 80' }), credentials: good, headerKey: null });
    expect(r.status).toBe(422);
    expect(JSON.stringify(r.body)).toContain('valor exato');
  });
  it('a body with an owner field is rejected', async () => {
    const r = await handleEntryManual(build().dep, { body: body({ user_id: Account }), credentials: good, headerKey: null });
    expect(r).toMatchObject({ status: 422, body: { error: { field: 'user_id' } } });
  });
  it('without an idempotency key → 422', async () => {
    const withoutKey: Record<string, unknown> = body();
    delete withoutKey['idempotency_key'];
    expect((await handleEntryManual(build().dep, { body: withoutKey, credentials: good, headerKey: null })).status).toBe(422);
  });
});
