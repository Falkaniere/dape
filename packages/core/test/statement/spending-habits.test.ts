import { describe, expect, it } from 'vitest';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import type { Snapshot, TransactionSnapshot } from '../../src/projection/snapshot';
import { missingStatements, spendingHabits } from '../../src/statement/spending-habits';
import { cardPace } from '../../src/statement/spending-pace';
import { R, c, checkingAccount, creditCard, d, installment, snapshotEmpty, tx } from '../projection/helpers';

const today = d('2027-01-13');
const buy = (id: string, date: string, amount: number, over: Partial<TransactionSnapshot> = {}) => tx(id, { cardId: 'card', date: d(date), amount: R(amount), source: 'pdf', ...over });
const snap = (transactions: TransactionSnapshot[], over: Partial<Snapshot> = {}): Snapshot => ({ ...snapshotEmpty(), accounts: [checkingAccount()], cards: [creditCard()], transactions, ...over });
const habits = (s: Snapshot) => spendingHabits(s, creditCard(), today, nationalBankHolidays);

/** Cycles that open on 25/09, 25/10 and 25/11. */
const THREE = [
  buy('m1', '2026-09-26', 3000, { category: 'mercado' }), buy('r1', '2026-10-15', 1000, { category: 'restaurantes' }), buy('n1', '2026-10-05', 3990, { description: 'NETFLIX.COM 123' }),
  buy('m2', '2026-10-31', 5000, { category: 'mercado' }), buy('n2', '2026-11-05', 3990, { description: 'Netflix.com 456' }),
  buy('m3', '2026-12-20', 4000, { category: 'mercado' }), buy('n3', '2026-12-05', 4190, { description: 'NETFLIX.COM' }),
];

describe('spendingHabits', () => {
  it('sums the categories of the 3 statements, largest first, with what has no category apart', () => {
    expect(habits(snap(THREE))).toMatchObject({
      months: ['2026-11', '2026-12', '2027-01'], total: 25170,
      categories: [{ category: 'mercado', amount: 12000 }, { category: 'restaurantes', amount: 1000 }], uncategorized: 12170,
    });
  });
  it('the usual amount is the one the projection repeats', () => {
    const s = snap(THREE);
    expect(habits(s)?.perCycle).toBe(cardPace(s, creditCard(), today, nationalBankHolidays)?.perCycle);
  });
  it('the first week is the opening day and the 6 after it', () => {
    expect(habits(snap(THREE))?.firstWeek).toBe(8000);
    expect(habits(snap([...THREE, buy('late', '2026-11-01', 700)]))?.firstWeek).toBe(8000);
  });
  it('a charge once in every statement with about the same amount repeats; the last amount is the one shown', () => {
    expect(habits(snap(THREE))?.recurring).toEqual([{ description: 'NETFLIX.COM', amount: 4190 }]);
  });
  it('twice in a statement, missing in one, or with amounts far apart is not a repeated charge', () => {
    expect(habits(snap([...THREE, buy('again', '2026-12-06', 4190, { description: 'NETFLIX.COM' })]))?.recurring).toEqual([]);
    expect(habits(snap(THREE.filter((t) => t.id !== 'n2')))?.recurring).toEqual([]);
    expect(habits(snap(THREE.map((t) => (t.id === 'n3' ? { ...t, amount: R(9000), totalAmount: R(9000) } : t))))?.recurring).toEqual([]);
  });
  it('a description without letters never repeats', () => {
    expect(habits(snap(['2026-10-01', '2026-11-01', '2026-12-01'].map((date, i) => buy(`x${i}`, date, 500, { description: `${i}23` }))))?.recurring).toEqual([]);
  });
  it("installments, bills and other people's purchases change nothing", () => {
    const more = [
      buy('i', '2026-12-01', 90000, { nInstallments: 2 }), buy('t', '2026-11-26', 80000, { counterpart: 'Irmão', category: 'mercado' }), buy('b', '2026-11-26', 7000, { billId: 'b' }),
    ];
    expect(habits(snap([...THREE, ...more], { installments: [installment('i', 1, 2, 45000, c('2027-01')), installment('i', 2, 2, 45000, c('2027-02'))] }))).toEqual(habits(snap(THREE)));
  });
  it('a category whose refunds are larger than the purchases is not one of the largest', () => {
    const s = snap([...THREE, buy('s', '2026-12-10', 100, { category: 'saude' }), tx('back', { type: 'reversal', reversedId: 's', date: d('2026-12-12'), amount: R(100) })]);
    expect(habits(s)?.categories.map((x) => x.category)).toEqual(['mercado', 'restaurantes']);
  });
  it('with a statement missing in the middle there is no pattern', () => {
    const gap = snap(THREE.map((t) => (t.date < '2026-10-25' ? { ...t, date: d('2026-09-10') } : t)));
    expect(cardPace(gap, creditCard(), today, nationalBankHolidays)?.cycles).toBe(3);
    expect(habits(gap)).toBeNull();
    expect(missingStatements([{ referenceMonth: c('2027-01') }, { referenceMonth: c('2026-12') }, { referenceMonth: c('2026-10') }])).toEqual(['2026-11']);
    expect(missingStatements([])).toEqual([]);
  });
  it('statements sent as photos count as read', () => {
    const photo = (printedOnStatement: boolean) => snap(THREE.map((t) => ({ ...t, source: 'photo', printedOnStatement })));
    expect(habits(photo(true))).toEqual(habits(snap(THREE)));
    expect(habits(photo(false))).toBeNull();
  });
  it('without 3 statements there is no pattern', () => {
    expect(habits(snap(THREE.filter((t) => t.date > '2026-10-24')))).toBeNull();
  });
});
