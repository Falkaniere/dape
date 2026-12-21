import { describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import { proposeTransaction } from '@/server/ai/tools/transaction-propose';
import type { NewProposal } from '@/server/ports/proposals-repository';
import { TX, golden02 } from './support';

function build() {
  const saved: NewProposal[] = [];
  const dep = {
    repo: { insert: async (_tx: unknown, p: NewProposal) => void saved.push(p) },
    snapshot: { load: async () => ({ snapshot: golden02.snapshot, dataVersion: 1 }) },
    clock: { today: () => civilDate('2027-03-01'), now: () => new Date('2027-03-01T12:00:00Z') },
    ids: () => 'prop-1',
  };
  return { dep, saved };
}
const input = (over: Record<string, unknown> = {}) => ({
  type: 'expense', amount_text: '84,90', description: 'Mercado', date_text: null, payment_method_id: 'cc', destination_id: null,
  installments_text: null, interest_text: null, category: null, reversed_transaction_id: null, link_id: null, nickname_counterpart: null, ...over,
});

describe('propose_transaction', () => {
  it('creates a pending proposal (confirms nothing) from the user\'s literal text', async () => {
    const { dep, saved } = build();
    const r = await proposeTransaction(dep, TX, input());
    expect(r.error).toBe(false);
    expect(JSON.parse(r.content)).toMatchObject({ proposal_id: 'prop-1', status: 'pending' });
    expect(saved).toHaveLength(1);
  });

  it('a nonexistent payment-method id and another user\'s give the same answer', async () => {
    const a = await proposeTransaction(build().dep, TX, input({ payment_method_id: 'nao-existe' }));
    const b = await proposeTransaction(build().dep, TX, input({ payment_method_id: 'f0000000-0000-4000-8000-0000000000ff' }));
    expect(a).toEqual(b);
  });

  it('a user_id field (or any extra) is refused', async () => {
    const { dep, saved } = build();
    const r = await proposeTransaction(dep, TX, { ...input(), user_id: 'x' });
    expect(r.error).toBe(true);
    expect(saved).toHaveLength(0);
  });
});
