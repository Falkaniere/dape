import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@dape/core';
import { getHabits } from '@/server/use-cases/spending/get-habits';
import { TODAY, nowSnapshot, reais } from '../../../fixtures/now-snapshot';

describe('getHabits', () => {
  it('gives the pattern of the card and how the month ends at that pace', () => {
    const r = getHabits(nowSnapshot, TODAY);
    expect(r.cards).toMatchObject([{ cardName: 'Cartão principal', statements: 3, perCycle: reais(3307.5), habits: { months: ['2026-11', '2026-12', '2027-01'] } }]);
    expect(r.monthEnd).toEqual({ referenceMonth: '2027-02', endBalance: reais(-889.75) });
  });
  it('only the asked cards, and never an archived one', () => {
    expect(getHabits(nowSnapshot, TODAY, new Set(['other'])).cards).toEqual([]);
    expect(getHabits({ ...nowSnapshot, cards: nowSnapshot.cards.map((c) => ({ ...c, archived: true })) }, TODAY).cards).toEqual([]);
  });
  it('with fewer statements there is a usual amount and no pattern', () => {
    const s: Snapshot = { ...nowSnapshot, transactions: nowSnapshot.transactions.filter((t) => t.id !== 'cycle-nov' && t.id !== 'cycle-dec'), installments: nowSnapshot.installments.filter((i) => i.transactionId !== 'cycle-nov' && i.transactionId !== 'cycle-dec') };
    expect(getHabits(s, TODAY).cards[0]).toMatchObject({ statements: 1, perCycle: reais(3307.5), habits: null });
  });
});
