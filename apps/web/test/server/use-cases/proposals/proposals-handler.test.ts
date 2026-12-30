import { describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import { handleConfirmation, handleUndo } from '@/server/use-cases/proposals/proposals-handler';
import type { ProposalsHandlerDependencies } from '@/server/use-cases/proposals/proposals-handler';
import type { Tx } from '@/server/ports/db-transaction-executor';

const ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER = '11111111-1111-4111-8111-111111111111';
const good = { authorization: 'Bearer bom', cookies: {} };

function build(over: { confirm?: unknown; undo?: string; transactions?: unknown[]; bills?: unknown[] } = {}) {
  const events: string[] = [];
  const idem = new Map<string, { status: number; resourceId: string | null }>();
  const writes: (boolean | undefined)[] = [];
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (t: Tx) => Promise<unknown>, o?: { write?: boolean }) => (writes.push(o?.write), fn({} as Tx)) },
    verifier: { verify: async (t: string) => { if (t !== 'bom') throw new Error('x'); return { sub: USER, role: 'authenticated' as const }; } },
    operation: {
      findIdempotency: async (_t: Tx, k: string) => idem.get(k) ?? null,
      recordIdempotency: async (_t: Tx, k: string, _r: string, s: number, id: string | null) => void idem.set(k, { status: s, resourceId: id }),
      recordEvent: async (_t: Tx, a: string) => void events.push(a),
    },
    proposals: {
      lock: async () => (over.confirm === undefined ? null : over.confirm),
      markConfirmed: async () => undefined, siblingReceivables: async () => [], insert: async () => undefined,
    },
    transactions: { insert: async () => undefined, undo: async () => over.undo ?? 'undone', forgetReportedTotalOf: async () => undefined, findOrCreateCounterpart: async () => 't', insertReceivable: async () => undefined },
    snapshot: { load: async () => ({ snapshot: { accounts: [], cards: [], reportedBalances: [], statements: [], transactions: over.transactions ?? [], installments: [], bills: over.bills ?? [], incomes: [], receivables: [], debts: [] }, dataVersion: 1 }) },
    clock: { today: () => civilDate('2027-01-05'), now: () => new Date() },
    ids: (() => { let n = 0; return () => `id-${++n}`; })(),
  } as unknown as ProposalsHandlerDependencies;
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
  it('nonexistent proposal (or another user\'s) → 404', async () => {
    expect((await handleConfirmation(build().dep, { proposalId: ID, body: null, credentials: good })).status).toBe(404);
  });
  it('already confirmed → repeated 200, with no new event', async () => {
    const m = build({ confirm: { id: ID, status: 'confirmed', data: {}, missingFields: [], transactionId: 'L1' } });
    const r = await handleConfirmation(m.dep, { proposalId: ID, body: null, credentials: good });
    expect(r).toEqual({ status: 200, body: { transaction_id: 'L1', repeated: true } });
    expect(m.events).toEqual([]);
    expect(m.writes).toEqual([true]);
  });
  it('invalid idempotency key → 422', async () => {
    expect((await handleConfirmation(build().dep, { proposalId: ID, body: { idempotency_key: 'x' }, credentials: good })).status).toBe(422);
  });
  it('something that is not the name of a category → 422 without touching the database', async () => {
    const m = build();
    for (const category of ['', 'x'.repeat(41), 7, null]) expect((await handleConfirmation(m.dep, { proposalId: ID, body: { category }, credentials: good })).status).toBe(422);
    expect(m.writes).toEqual([]);
  });
  it('a registered bill → 409 with the question, then recorded with the answer; an unreadable answer → 422', async () => {
    const data = {
      type: 'expense', amount: 80000, totalAmount: 80000, description: 'Pix', date: '2027-01-05', paymentMethodId: ID, paymentMethodType: 'account', destinationId: null, installments: 1, interestPpm: null, category: null,
      reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, source: 'chat', kind: 'transaction', transactionProposalId: null, documentInstallment: null, statementMonth: null,
    };
    const bills = [{ id: USER, description: 'Aluguel', amount: 80000, recurrence: 'monthly', dueDay: 7, dueMonth: null, start: '2026-01-01', end: null }];
    const m = build({ confirm: { id: ID, status: 'pending', data, missingFields: [], transactionId: null }, bills });
    const confirm = (body: Record<string, unknown> | null) => handleConfirmation(m.dep, { proposalId: ID, body, credentials: good });
    expect(await confirm(null)).toMatchObject({ status: 409, body: { error: { field: 'registered' }, matches: [{ id: USER, reference_month: '2027-01' }] } });
    expect(await confirm({ registry: 'sim' })).toMatchObject({ status: 422, body: { error: { field: 'registry' } } });
    expect(m.events).toEqual([]);
    expect((await confirm({ registry: { id: USER, reference_month: '2027-01' } })).status).toBe(201);
  });
  it('proposta expirada → 409', async () => {
    const m = build({ confirm: { id: ID, status: 'expired', data: {}, missingFields: [], transactionId: null } });
    expect((await handleConfirmation(m.dep, { proposalId: ID, body: null, credentials: good })).status).toBe(409);
  });
});

describe('handleUndo', () => {
  it('undoes with 200 and records the event once', async () => {
    const m = build();
    expect((await handleUndo(m.dep, { transactionId: ID, credentials: good })).status).toBe(200);
    expect(m.events).toEqual(['undo']);
  });
  it('undoing again → 200 with no new event', async () => {
    const m = build({ undo: 'already_undone' });
    expect((await handleUndo(m.dep, { transactionId: ID, credentials: good })).status).toBe(200);
    expect(m.events).toEqual([]);
  });
  it('nonexistent or another user\'s → 404', async () => {
    expect((await handleUndo(build({ undo: 'not_found' }).dep, { transactionId: ID, credentials: good })).status).toBe(404);
  });
  it('without a session → 401', async () => {
    expect((await handleUndo(build().dep, { transactionId: ID, credentials: { authorization: null, cookies: {} } })).status).toBe(401);
  });
  it('a purchase with a refund on it stays: undoing it alone would lose the refund from sight', async () => {
    const m = build({ transactions: [{ id: 'r', type: 'reversal', reversedId: ID, receivableId: null }] });
    expect(await handleUndo(m.dep, { transactionId: ID, credentials: good })).toMatchObject({ status: 409, body: { error: { message: expect.stringContaining('Desfaça primeiro') as string } } });
    expect(m.events).toEqual([]);
  });
});
