import { describe, expect, it } from 'vitest';
import type { Tx } from '@/server/ports/db-transaction-executor';
import { announceHabits } from '@/server/use-cases/spending/announce-habits';
import type { AnnounceHabitsDependencies } from '@/server/use-cases/spending/announce-habits';
import { TODAY, nowSnapshot } from '../../../fixtures/now-snapshot';

const BATCH = 'd1111111-1111-4111-8111-111111111111';
const credentials = { authorization: 'Bearer jwt', cookies: {} };

function build({ session = true, status = 'confirmed' } = {}) {
  const added: { role: string; text: string; conversationId: string }[] = [];
  const dep = {
    executor: { withUserDbTransaction: async (_c: unknown, fn: (tx: Tx) => Promise<unknown>) => fn({} as Tx) },
    verifier: { verify: async () => { if (!session) throw new Error('x'); return { sub: BATCH, role: 'authenticated' as const }; } },
    batches: { batchProposals: async () => [{ status, data: { paymentMethodType: 'card', paymentMethodId: 'card', statementMonth: '2027-01' } }] },
    conversations: { currentConversation: async () => 'c1', add: async (_tx: Tx, m: (typeof added)[number]) => void added.push(m), last: async () => added.slice(-1) },
    snapshot: { load: async () => ({ snapshot: nowSnapshot, dataVersion: 1 }) },
    clock: { today: () => TODAY }, ids: () => 'new',
  } as unknown as AnnounceHabitsDependencies;
  return { dep, added };
}

describe('announceHabits', () => {
  it('writes the patterns in the conversation, not as something the AI said', async () => {
    const { dep, added } = build();
    expect((await announceHabits(dep, { body: { batch_ids: [BATCH] }, credentials })).status).toBe(200);
    expect(added).toMatchObject([{ role: 'system', conversationId: 'c1', text: expect.stringContaining('Gasto típico: R$ 3.307,50') }]);
  });
  it('asked again, it does not repeat the message', async () => {
    const { dep, added } = build();
    for (let i = 0; i < 2; i++) expect((await announceHabits(dep, { body: { batch_ids: [BATCH] }, credentials })).status).toBe(200);
    expect(added).toHaveLength(1);
  });
  it('401 without a session, 422 without ids, 404 when nothing was recorded', async () => {
    expect((await announceHabits(build({ session: false }).dep, { body: { batch_ids: [BATCH] }, credentials })).status).toBe(401);
    expect((await announceHabits(build().dep, { body: { batch_ids: [] }, credentials })).status).toBe(422);
    const none = build({ status: 'discarded' });
    expect((await announceHabits(none.dep, { body: { batch_ids: [BATCH] }, credentials })).status).toBe(404);
    expect(none.added).toEqual([]);
  });
});
