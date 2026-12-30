import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@dape/core';
import { reopenBatch } from '@/server/use-cases/documents/reopen-batch';
import type { ReopenDependencies } from '@/server/use-cases/documents/reopen-batch';
import type { BatchProposal } from '@/server/ports/batches-repository';
import type { ProposalData } from '@/server/validation/transaction-input';

const claims = { sub: 'u', role: 'authenticated' as const };
const data: ProposalData = {
  type: 'expense', amount: 5000, totalAmount: 5000, description: 'Mercado', date: '2027-01-04', paymentMethodId: 'acc', paymentMethodType: 'account',
  destinationId: null, installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null,
  source: 'pdf', kind: 'transaction', transactionProposalId: null, documentInstallment: null, statementMonth: null,
};
const line: BatchProposal = { id: 'p1', status: 'pending', missingFields: [], hasDuplicateSuspicion: false, data };

function build(reopened: boolean, transactions: unknown[] = [], lines: BatchProposal[] = [line]) {
  let stored = lines;
  const updates: { id: string; duplicateOf: string | null }[] = [];
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
    batches: {
      reopen: async () => reopened,
      batchProposals: async () => stored,
      details: async () => ({ source: 'pdf', documentTotal: 5000, carried: 0, warnings: ['Página 2 ilegível.'] }),
      updateProposal: async (_t: never, id: string, _d: unknown, _m: unknown, duplicateOf: string | null) => {
        updates.push({ id, duplicateOf });
        stored = stored.map((l) => (l.id === id ? { ...l, hasDuplicateSuspicion: duplicateOf !== null } : l));
      },
    },
    snapshot: { load: async () => ({ snapshot: { accounts: [], cards: [], transactions, installments: [], bills: [], incomes: [] } as unknown as Snapshot, dataVersion: 1 }) },
  } as unknown as ReopenDependencies;
  return { dep, updates };
}

describe('reopenBatch', () => {
  it('gives back the lines, checked as in the first review', async () => {
    const { dep, updates } = build(true);
    expect(await reopenBatch(dep, claims, 'b1')).toMatchObject({ type: 'batch', batchId: 'b1', documentTotal: 5000, warnings: ['Página 2 ilegível.'], items: [{ proposalId: 'p1', checkedByDefault: true }] });
    expect(updates).toEqual([]);
  });

  it('is not found when the batch cannot be reopened', async () => {
    expect(await reopenBatch(build(false).dep, claims, 'b1')).toEqual({ type: 'not_found' });
  });

  it('unchecks a line recorded by hand after the discard', async () => {
    const manual = { id: 't1', accountId: 'acc', cardId: null, totalAmount: 5000, date: '2027-01-04', description: 'Mercado', source: 'manual', externalId: null };
    const { dep, updates } = build(true, [manual]);
    expect(await reopenBatch(dep, claims, 'b1')).toMatchObject({ items: [{ checkedByDefault: false, duplicate: { type: 'recorded' } }] });
    expect(updates).toEqual([{ id: 'p1', duplicateOf: 't1' }]);
  });

  it('clears a suspicion whose transaction was undone', async () => {
    const { dep, updates } = build(true, [], [{ ...line, hasDuplicateSuspicion: true }]);
    expect(await reopenBatch(dep, claims, 'b1')).toMatchObject({ items: [{ checkedByDefault: true }] });
    expect(updates).toEqual([{ id: 'p1', duplicateOf: null }]);
  });
});
