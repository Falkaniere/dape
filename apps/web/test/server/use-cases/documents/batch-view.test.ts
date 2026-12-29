import { describe, expect, it } from 'vitest';
import { cents } from '@dape/core';
import { readBatchView } from '@/server/use-cases/documents/batch-view';
import type { BatchDetails, BatchProposal } from '@/server/ports/batches-repository';

const details: BatchDetails = { source: 'pdf', documentTotal: cents(438520), carried: cents(0), warnings: ['Página 2 ilegível.'] };
const line = (id: string, status: BatchProposal['status']): BatchProposal => ({
  id, status, missingFields: [], hasDuplicateSuspicion: false,
  data: { type: 'expense', amount: 100, totalAmount: 100, description: id, date: '2026-12-22', installments: 1, documentInstallment: null, statementMonth: '2026-12' },
});
const batches = (d: BatchDetails | null, lines: BatchProposal[] | null) => ({ details: async () => d, batchProposals: async () => lines });

describe('readBatchView', () => {
  it('joins what the reading said with the lines still waiting', async () => {
    const view = await readBatchView(batches(details, [line('p1', 'pending'), line('p2', 'confirmed')]), {} as never, 'b1');
    expect(view).toMatchObject({ batchId: 'b1', ...details, statementMonth: '2026-12', items: [{ proposalId: 'p1' }] });
    expect(view?.items).toHaveLength(1);
  });

  it('is null for a batch that is not the user\'s', async () => {
    expect(await readBatchView(batches(null, null), {} as never, 'b1')).toBeNull();
  });

  it('uses the lines it is given', async () => {
    expect((await readBatchView(batches(details, []), {} as never, 'b1', [line('p9', 'pending')]))?.items[0]?.proposalId).toBe('p9');
  });
});
