import { describe, expect, it } from 'vitest';
import { dateCivil } from '@dape/core';
import { proposeEntry } from '@/server/ai/tools/propose-entry';
import type { NewProposal } from '@/server/ports/repository-proposals';
import { TX, golden02 } from './support';

function build() {
  const recorded: NewProposal[] = [];
  const dep = {
    repo: { insert: async (_tx: unknown, p: NewProposal) => void recorded.push(p) },
    snapshot: { load: async () => ({ snapshot: golden02.snapshot, versionData: 1 }) },
    clock: { today: () => dateCivil('2027-03-01'), now: () => new Date('2027-03-01T12:00:00Z') },
    ids: () => 'prop-1',
  };
  return { dep, recorded };
}
const input = (about: Record<string, unknown> = {}) => ({
  type: 'expense', value_text: '84,90', description: 'Mercado', date_text: null, method_id: 'cc', destination_id: null,
  installments_text: null, interest_text: null, category: null, reverses_entry_id: null, link_id: null, counterparty_nickname: null, ...about,
});

describe('propose_entry', () => {
  it('creates a pending proposal (confirms nothing) from the user\'s literal text', async () => {
    const { dep, recorded } = build();
    const r = await proposeEntry(dep, TX, input());
    expect(r.error).toBe(false);
    expect(JSON.parse(r.content)).toMatchObject({ proposal_id: 'prop-1', status: 'pending' });
    expect(recorded).toHaveLength(1);
  });

  it('a nonexistent method id and another user\'s give the same answer', async () => {
    const a = await proposeEntry(build().dep, TX, input({ method_id: 'not-exists' }));
    const b = await proposeEntry(build().dep, TX, input({ method_id: 'f0000000-0000-4000-8000-0000000000ff' }));
    expect(a).toEqual(b);
  });

  it('a user_id field (or any extra) is refused', async () => {
    const { dep, recorded } = build();
    const r = await proposeEntry(dep, TX, { ...input(), user_id: 'x' });
    expect(r.error).toBe(true);
    expect(recorded).toHaveLength(0);
  });
});
