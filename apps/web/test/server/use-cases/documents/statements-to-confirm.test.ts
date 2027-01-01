import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@dape/core';
import type { Tx } from '@/server/ports/db-transaction-executor';
import { statementsToConfirm } from '@/server/use-cases/documents/statements-to-confirm';
import { TODAY, nowSnapshot, reais } from '../../../fixtures/now-snapshot';
import { d } from '../../../../../../packages/core/test/projection/helpers';

const CLAIMS = { sub: 'u1', role: 'authenticated' as const };
const line = (month: string | null, status = 'confirmed') => ({ id: 'p', status, missingFields: [], hasDuplicateSuspicion: false, data: { paymentMethodType: 'card', paymentMethodId: 'card', statementMonth: month } });
const BATCHES: Record<string, unknown[]> = { nov: [line('2026-11')], dec: [line('2026-12')], jan: [line('2027-01')], open: [line('2027-02')], left: [line('2027-01', 'discarded')], other: [line(null)] };

const ask = (snapshot: Snapshot, ids: string[]) => statementsToConfirm({
  executor: { withUserDbTransaction: async (_c, fn) => fn({} as Tx) },
  batches: { batchProposals: async (_tx: Tx, id: string) => BATCHES[id] ?? null } as never,
  snapshot: { load: async () => ({ snapshot, dataVersion: 1 }), dataVersion: async () => 1 } as never,
  proposals: { clock: { today: () => TODAY, now: () => new Date() } },
}, CLAIMS, ids);
const unpaid: Snapshot = { ...nowSnapshot, transactions: nowSnapshot.transactions.filter((t) => t.type !== 'statement_payment') };
const since = (date: string): Snapshot => ({ ...unpaid, reportedBalances: [...unpaid.reportedBalances, ...unpaid.reportedBalances.map((b) => ({ ...b, date: d(date) }))] });

describe('statementsToConfirm', () => {
  it('asks about the closed ones that still leave the balance, oldest first', async () => {
    const r = await ask(since('2026-10-20'), ['jan', 'nov', 'dec', 'open']);
    expect(r.map((x) => [x.batchId, x.referenceMonth])).toEqual([['nov', '2026-11'], ['dec', '2026-12'], ['jan', '2027-01']]);
    expect(r[0]).toMatchObject({ amount: reais(3307.5), dueAt: '2026-11-05' });
  });
  it('one from before the first reported balance is history', async () => {
    expect((await ask(unpaid, ['nov', 'dec', 'jan'])).map((x) => x.batchId)).toEqual(['jan']);
  });
  it('nothing about a paid one, one that was not recorded, another document or an unknown batch', async () => {
    expect(await ask(nowSnapshot, ['nov', 'dec', 'jan'])).toEqual([]);
    expect(await ask(unpaid, ['left', 'other', 'ghost'])).toEqual([]);
  });
});
