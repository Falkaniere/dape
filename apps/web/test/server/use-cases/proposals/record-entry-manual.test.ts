import { describe, expect, it } from 'vitest';
import { dateCivil } from '@dape/core';
import { recordEntryManual } from '@/server/use-cases/proposals/record-entry-manual';
import type { ConfirmationDependencies } from '@/server/use-cases/proposals/confirm-proposal';
import type { Tx } from '@/server/ports/executor-transactional';
import type { ProposalBlocked } from '@/server/ports/repository-proposals';

const Account = 'c0000000-0000-4000-8000-000000000001';
const input = (about = {}) => ({
  type: 'expense' as const, value_text: '84,90', description: 'Mercado', date_text: null, method_id: Account, destination_id: null, installments_text: null,
  interest_text: null, category: null, reverses_entry_id: null, link_id: null, counterparty_nickname: null, ...about,
});

function build() {
  const saved = new Map<string, ProposalBlocked>();
  const inserted: string[] = [];
  let n = 0;
  const dep = {
    proposals: {
      insert: async (_t: Tx, p: { id: string; data: unknown; fieldsMissing: string[] }) => void saved.set(p.id, { id: p.id, status: 'pending', data: p.data, fieldsMissing: p.fieldsMissing, entryId: null }),
      block: async (_t: Tx, id: string) => saved.get(id) ?? null,
      markConfirmed: async (_t: Tx, id: string, l: string) => void saved.set(id, { ...(saved.get(id) as ProposalBlocked), status: 'confirmed', entryId: l }),
      siblingsReceivable: async () => [],
    },
    entries: { insert: async (_t: Tx, l: { id: string }) => void inserted.push(l.id), undo: async () => 'undone', findOrCreateCounterparty: async () => 't', insertReceivable: async () => undefined },
    snapshot: { load: async () => ({ versionData: 1, snapshot: { accounts: [{ id: Account, name: 'Itaú', type: 'checking', entersInCash: true, entersInPosition: true }], cards: [], balancesProvided: [], invoices: [], entries: [], installments: [], commitments: [], incomes: [], receivable: [], debts: [] } }) },
    clock: { today: () => dateCivil('2027-01-05'), now: () => new Date() },
    ids: () => `id-${++n}`,
  } as unknown as ConfirmationDependencies;
  return { dep, inserted };
}

describe('recordEntryManual', () => {
  it('creates the proposal and then confirms it', async () => {
    const m = build();
    const r = await recordEntryManual(m.dep, {} as Tx, input(), { confirmAnyway: false });
    expect(r).toMatchObject({ type: 'created', summary: 'R$ 84,90 · Mercado · hoje · Itaú' });
    expect(m.inserted).toHaveLength(1);
  });
  it('missing data → returns the questions and does not create an entry', async () => {
    const m = build();
    const r = await recordEntryManual(m.dep, {} as Tx, input({ value_text: 'uns 80' }), { confirmAnyway: false });
    expect(r).toMatchObject({ type: 'missing', missing: [{ field: 'value' }] });
    expect(m.inserted).toEqual([]);
  });
});
