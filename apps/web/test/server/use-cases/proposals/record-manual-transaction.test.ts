import { describe, expect, it } from 'vitest';
import { civilDate, referenceMonth } from '@dape/core';
import { recordManualTransaction } from '@/server/use-cases/proposals/record-manual-transaction';
import type { ConfirmationDependencies } from '@/server/use-cases/proposals/confirm-proposal';
import type { Tx } from '@/server/ports/db-transaction-executor';
import type { LockedProposal } from '@/server/ports/proposals-repository';

const ACCOUNT = 'c0000000-0000-4000-8000-000000000001';
const input = (over = {}) => ({
  type: 'expense' as const, amount_text: '84,90', description: 'Mercado', date_text: null, payment_method_id: ACCOUNT, destination_id: null, installments_text: null,
  interest_text: null, category: null, reversed_transaction_id: null, link_id: null, nickname_counterpart: null, ...over,
});

const rent = { id: 'rent', description: 'Aluguel', amount: 80000, recurrence: 'monthly', dueDay: 7, dueMonth: null, start: '2026-01-01', end: null };

function build(bills: unknown[] = []) {
  const stored = new Map<string, LockedProposal>();
  const inserted: string[] = [];
  let n = 0;
  const dep = {
    proposals: {
      insert: async (_t: Tx, p: { id: string; data: unknown; missingFields: string[] }) => void stored.set(p.id, { id: p.id, status: 'pending', data: p.data, missingFields: p.missingFields, transactionId: null }),
      lock: async (_t: Tx, id: string) => stored.get(id) ?? null,
      markConfirmed: async (_t: Tx, id: string, l: string) => void stored.set(id, { ...(stored.get(id) as LockedProposal), status: 'confirmed', transactionId: l }),
      siblingReceivables: async () => [],
    },
    transactions: { insert: async (_t: Tx, l: { id: string }) => void inserted.push(l.id), undo: async () => 'undone', findOrCreateCounterpart: async () => 't', insertReceivable: async () => undefined },
    snapshot: { load: async () => ({ dataVersion: 1, snapshot: { accounts: [{ id: ACCOUNT, name: 'Itaú', type: 'checking', inCash: true, inPosition: true }], cards: [], reportedBalances: [], statements: [], transactions: [], installments: [], bills, incomes: [], receivables: [], debts: [] } }) },
    clock: { today: () => civilDate('2027-01-05'), now: () => new Date() },
    ids: () => `id-${++n}`,
  } as unknown as ConfirmationDependencies;
  return { dep, inserted };
}

describe('recordManualTransaction', () => {
  it('creates the proposal and then confirms', async () => {
    const m = build();
    const r = await recordManualTransaction(m.dep, {} as Tx, input(), { confirmAnyway: false });
    expect(r).toMatchObject({ type: 'created', summary: 'R$ 84,90 · Mercado · hoje · Itaú' });
    expect(m.inserted).toHaveLength(1);
  });
  it('missing data → returns the questions and creates no transaction', async () => {
    const m = build();
    const r = await recordManualTransaction(m.dep, {} as Tx, input({ amount_text: 'uns 80' }), { confirmAnyway: false });
    expect(r).toMatchObject({ type: 'missing', missing: [{ field: 'amount' }] });
    expect(m.inserted).toEqual([]);
  });
  it('asks about a registered bill; the answer goes on and the effect says it', async () => {
    const m = build([rent]);
    const pix = input({ amount_text: '800', description: 'Pix' });
    expect(await recordManualTransaction(m.dep, {} as Tx, pix, { confirmAnyway: false })).toMatchObject({ type: 'registered', matches: [{ id: 'rent' }] });
    const r = await recordManualTransaction(m.dep, {} as Tx, pix, { confirmAnyway: false, registry: { id: 'rent', referenceMonth: referenceMonth('2027-01') } });
    expect(r).toMatchObject({ type: 'created', effects: [expect.any(String), expect.stringContaining('É o pagamento de Aluguel')] });
  });
});
