import { describe, expect, it } from 'vitest';
import { dateCivil } from '@dape/core';
import { handleConfirmation, handleUndo } from '@/server/use-cases/proposals/gate-proposals';
import type { ProposalsGateDependencies } from '@/server/use-cases/proposals/gate-proposals';
import type { Tx } from '@/server/ports/executor-transactional';

const ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const User = '11111111-1111-4111-8111-111111111111';
const good = { authorization: 'Bearer good', cookies: {} };

function build(about: { confirm?: unknown; undo?: string } = {}) {
  const events: string[] = [];
  const idem = new Map<string, { status: number; resourceId: string | null }>();
  const writes: (boolean | undefined)[] = [];
  const dep = {
    executor: { withUserTransaction: async (_c: unknown, fn: (t: Tx) => Promise<unknown>, o?: { write?: boolean }) => (writes.push(o?.write), fn({} as Tx)) },
    verifier: { verify: async (t: string) => { if (t !== 'good') throw new Error('x'); return { sub: User, role: 'authenticated' as const }; } },
    operation: {
      findIdempotency: async (_t: Tx, k: string) => idem.get(k) ?? null,
      recordIdempotency: async (_t: Tx, k: string, _r: string, s: number, id: string | null) => void idem.set(k, { status: s, resourceId: id }),
      recordEvent: async (_t: Tx, a: string) => void events.push(a),
    },
    proposals: {
      block: async () => (about.confirm === undefined ? null : about.confirm),
      markConfirmed: async () => undefined, siblingsReceivable: async () => [], insert: async () => undefined,
    },
    entries: { insert: async () => undefined, undo: async () => about.undo ?? 'undone', findOrCreateCounterparty: async () => 't', insertReceivable: async () => undefined },
    snapshot: { load: async () => ({ snapshot: { accounts: [], cards: [], balancesProvided: [], invoices: [], entries: [], installments: [], commitments: [], incomes: [], receivable: [], debts: [] }, versionData: 1 }) },
    clock: { today: () => dateCivil('2027-01-05'), now: () => new Date() },
    ids: (() => { let n = 0; return () => `id-${++n}`; })(),
  } as unknown as ProposalsGateDependencies;
  return { dep, events, idem, writes };
}

describe('handleConfirmation', () => {
  it('without a session → 401', async () => {
    expect((await handleConfirmation(build().dep, { proposalId: ID, body: null, credentials: { authorization: null, cookies: {} } })).status).toBe(401);
  });
  it('an id that is not a UUID → 404 (without touching the database)', async () => {
    const m = build();
    expect((await handleConfirmation(m.dep, { proposalId: 'abc', body: null, credentials: good })).status).toBe(404);
    expect(m.writes).toEqual([]);
  });
  it('a nonexistent proposal (or another user\'s) → 404', async () => {
    expect((await handleConfirmation(build().dep, { proposalId: ID, body: null, credentials: good })).status).toBe(404);
  });
  it('already confirmed → repeated 200, without a new event', async () => {
    const m = build({ confirm: { id: ID, status: 'confirmed', data: {}, fieldsMissing: [], entryId: 'L1' } });
    const r = await handleConfirmation(m.dep, { proposalId: ID, body: null, credentials: good });
    expect(r).toEqual({ status: 200, body: { entry_id: 'L1', repeated: true } });
    expect(m.events).toEqual([]);
    expect(m.writes).toEqual([true]);
  });
  it('an invalid idempotency key → 422', async () => {
    expect((await handleConfirmation(build().dep, { proposalId: ID, body: { idempotency_key: 'x' }, credentials: good })).status).toBe(422);
  });
  it('proposta expirada → 409', async () => {
    const m = build({ confirm: { id: ID, status: 'expired', data: {}, fieldsMissing: [], entryId: null } });
    expect((await handleConfirmation(m.dep, { proposalId: ID, body: null, credentials: good })).status).toBe(409);
  });
});

describe('handleUndo', () => {
  it('undoes with 200 and records the event once', async () => {
    const m = build();
    expect((await handleUndo(m.dep, { entryId: ID, credentials: good })).status).toBe(200);
    expect(m.events).toEqual(['undo']);
  });
  it('undoing again → 200 without a new event', async () => {
    const m = build({ undo: 'already_undone' });
    expect((await handleUndo(m.dep, { entryId: ID, credentials: good })).status).toBe(200);
    expect(m.events).toEqual([]);
  });
  it('nonexistent or another user\'s → 404', async () => {
    expect((await handleUndo(build({ undo: 'not_found' }).dep, { entryId: ID, credentials: good })).status).toBe(404);
  });
  it('without a session → 401', async () => {
    expect((await handleUndo(build().dep, { entryId: ID, credentials: { authorization: null, cookies: {} } })).status).toBe(401);
  });
});
