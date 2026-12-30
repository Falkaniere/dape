import { describe, expect, it } from 'vitest';
import { getReview } from '@/server/use-cases/documents/get-review';

const ID = 'd0000000-0000-4000-8000-000000000001';
const claims = { sub: 'u', role: 'authenticated' as const };
const build = (found = true) => ({
  executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: never) => Promise<unknown>) => fn({} as never) },
  batches: {
    details: async () => (found ? { source: 'pdf', documentTotal: 100, carried: 0, warnings: [] } : null),
    batchProposals: async () => (found ? [] : null),
  },
  snapshot: { load: async () => ({ snapshot: { accounts: [], cards: [], reportedBalances: [], statements: [], transactions: [], installments: [], bills: [], incomes: [], receivables: [], debts: [] }, dataVersion: 1 }) },
}) as unknown as Parameters<typeof getReview>[0];

describe('getReview', () => {
  it('reads the review, also after everything was decided', async () => {
    expect(await getReview(build(), claims, ID)).toMatchObject({ batchId: ID, documentTotal: 100, items: [] });
  });
  it('is null when it is not the user\'s, and does not ask the database about an id that is not one', async () => {
    expect(await getReview(build(false), claims, ID)).toBeNull();
    expect(await getReview({} as never, claims, 'x')).toBeNull();
  });
});
