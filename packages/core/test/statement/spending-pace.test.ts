import { describe, expect, it } from 'vitest';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import type { Snapshot, TransactionSnapshot } from '../../src/projection/snapshot';
import { accountPace, cardPace, paceEstimates } from '../../src/statement/spending-pace';
import { R, checkingAccount, creditCard, d, installment, c, snapshotEmpty, tx } from '../projection/helpers';

const today = d('2027-01-13');
const buy = (id: string, date: string, amount: number, over: Partial<TransactionSnapshot> = {}) => tx(id, { cardId: 'card', date: d(date), amount: R(amount), ...over });
const pay = (id: string, date: string, amount: number, over: Partial<TransactionSnapshot> = {}) => tx(id, { accountId: 'cc', date: d(date), amount: R(amount), ...over });
const snap = (transactions: TransactionSnapshot[], over: Partial<Snapshot> = {}): Snapshot => ({ ...snapshotEmpty(), accounts: [checkingAccount()], cards: [creditCard()], transactions, ...over });
const pace = (s: Snapshot) => cardPace(s, creditCard(), today, nationalBankHolidays);
/** Recorded before the oldest cycle used: from here on the cycles are complete. */
const first = buy('first', '2026-08-01', 1);

describe('cardPace', () => {
  it('median per day of the last 3 closed statements, times the days left', () => {
    // Cycles: 25/09-24/10 (30 days), 25/10-24/11 (31), 25/11-24/12 (30). Per day: 100, 200, 150. Left: 14/01-24/01 (11).
    const s = snap([first, buy('o', '2026-10-01', 3000), buy('n', '2026-11-01', 6200), buy('z', '2026-12-01', 4500)]);
    expect(pace(s)).toMatchObject({ cycles: 3, perCycle: 4500, upcoming: 1650 });
    expect(pace(s)?.perDay).toBe(150); // the upcoming estimate is 11 of these days
  });
  it('a statement older than the last 3 does not count', () => {
    const s = snap([first, buy('old', '2026-09-01', 999999), buy('o', '2026-10-01', 3000), buy('n', '2026-11-01', 3100), buy('z', '2026-12-01', 3000)]);
    expect(pace(s)).toMatchObject({ cycles: 3, upcoming: 1100 });
  });
  it("leaves out installments, other people's purchases and the open statement", () => {
    const s = snap([
      first, buy('z', '2026-12-01', 3000), buy('i', '2026-12-01', 90000, { nInstallments: 2 }), buy('t', '2026-12-01', 80000, { counterpart: 'Irmão' }), buy('now', '2027-01-10', 70000),
    ], { installments: [installment('i', 1, 2, 45000, c('2027-01'))] });
    expect(pace(s)).toEqual({ cycles: 1, perCycle: 3000, perDay: 100, upcoming: 1100 });
  });
  it('the cycle in which the person started is incomplete and does not count', () => {
    expect(pace(snap([buy('a', '2026-12-10', 3000)]))).toBeNull();
  });
  it.each(['pdf', 'spreadsheet'])('an imported statement is complete, even as the first one (%s)', (source) => {
    expect(pace(snap([buy('a', '2026-12-10', 3000, { source })]))).toMatchObject({ cycles: 1, upcoming: 1100 });
  });
  it('installments of an imported purchase do not make the following statements imported', () => {
    const s = snap([buy('i', '2026-11-10', 3000, { nInstallments: 3, source: 'pdf' }), buy('m', '2026-12-10', 500)], {
      installments: [installment('i', 1, 3, 1000, c('2026-12')), installment('i', 2, 3, 1000, c('2027-01')), installment('i', 3, 3, 1000, c('2027-02'))],
    });
    expect(pace(s)).toMatchObject({ cycles: 1, perCycle: 0, upcoming: 0 });
  });
  it('a bill paid with the card is not a habit: it already leaves as a bill', () => {
    const s = snap([first, buy('z', '2026-12-01', 3000), buy('bill', '2026-12-02', 900, { billId: 'b' }), tx('r', { type: 'reversal', reversedId: 'bill', date: d('2026-12-03'), amount: R(100) })]);
    expect(pace(s)).toMatchObject({ perCycle: 3000 });
  });
  it('a cycle without spending counts as zero when the app was in use, so one purchase is not a habit', () => {
    const used = ['2026-10-05', '2026-11-05', '2026-12-05'].map((date, i) => pay(`p${i}`, date, 10));
    expect(pace(snap([first, buy('once', '2026-09-10', 300000), ...used]))).toMatchObject({ cycles: 3, perCycle: 0, upcoming: 0 });
  });
  it('a card that was never used has no pace', () => {
    expect(pace(snap([pay('a', '2026-08-01', 10), pay('b', '2026-12-05', 10)]))).toBeNull();
  });
  it('ignores a cycle without days, from two statements with the same closing', () => {
    const known = ['2026-12', '2027-01'].map((m) => ({ id: m, cardId: 'card', referenceMonth: c(m), closesAt: d('2026-12-25'), dueAt: d('2027-01-05'), reportedTotal: null }));
    const s = snap([buy('x', '2026-12-01', 500, { nInstallments: 1, source: 'pdf' })], { statements: known, installments: [installment('x', 1, 1, 500, c('2027-01'))] });
    expect(pace(s)).toBeNull();
  });
  it('on the last day before the closing nothing else is to come', () => {
    expect(cardPace(snap([first, buy('z', '2026-12-01', 3000)]), creditCard(), d('2027-01-24'), nationalBankHolidays)).toMatchObject({ upcoming: 0 });
  });
  it('without history there is no pace', () => expect(pace(snap([buy('now', '2027-01-10', 70000)]))).toBeNull());
});

describe('accountPace', () => {
  it('a month without spending counts as zero when the app was in use', () => {
    const cards = ['2026-10-05', '2026-11-05', '2026-12-05'].map((date, i) => buy(`c${i}`, date, 10));
    expect(accountPace(snap([pay('first', '2026-08-02', 1), pay('once', '2026-09-10', 500000), ...cards]), today)).toMatchObject({ cycles: 3, perCycle: 0, upcoming: 0 });
  });
  it('median per month of what leaves the account without being a bill', () => {
    const s = snap([
      pay('first', '2026-08-02', 1), pay('o', '2026-10-05', 31000), pay('n', '2026-11-05', 30000), pay('z', '2026-12-05', 62000),
      pay('rent', '2026-12-05', 260000, { billId: 'b', referenceMonth: c('2026-12') }), pay('third', '2026-12-06', 5000, { counterpart: 'Ana' }),
    ]);
    // Per day: 1000, 1000, 2000. 18 days left in January.
    expect(accountPace(s, today)).toMatchObject({ cycles: 3, perCycle: 31000, upcoming: 18000 });
  });
  it('a refund lowers it, and an account outside the cash does not count', () => {
    const s = snap([pay('first', '2026-08-02', 1), pay('z', '2026-12-05', 3100), tx('r', { type: 'reversal', reversedId: 'z', date: d('2026-12-08'), amount: R(1000) }), pay('res', '2026-12-05', 9999, { accountId: 'reserve' })]);
    expect(accountPace(s, today)).toMatchObject({ cycles: 1, perCycle: 2100 });
  });
  it('without history there is no pace', () => expect(accountPace(snap([]), today)).toBeNull());
});

describe('paceEstimates', () => {
  it('the open statement gets what is still to come; the next ones, a whole cycle', () => {
    const r = paceEstimates(snap([first, buy('z', '2026-12-01', 3000)]), today, 3);
    expect(r.cardSpending).toEqual([
      { cardId: 'card', referenceMonth: '2027-02', amount: 1100 }, { cardId: 'card', referenceMonth: '2027-03', amount: 3000 }, { cardId: 'card', referenceMonth: '2027-04', amount: 3000 },
    ]);
    expect(r.cycles).toBe(1);
  });
  it('the months of the account start in the current one', () => {
    const r = paceEstimates(snap([pay('first', '2026-08-02', 1), pay('z', '2026-12-05', 31000)]), today, 2);
    expect(r.accountSpending).toEqual([{ referenceMonth: '2027-01', amount: 18000 }, { referenceMonth: '2027-02', amount: 31000 }]);
  });
  it('without history nothing is invented', () => {
    expect(paceEstimates(snap([]), today, 12)).toEqual({ cycles: 0, cardsWithoutPace: ['card'], cardSpending: [], accountSpending: [] });
  });
  it('with two cards, the shorter history is the one reported', () => {
    const s = snap([first, buy('z', '2026-12-01', 3000)], { cards: [creditCard(), creditCard('other')] });
    expect(paceEstimates(s, today, 1)).toMatchObject({ cycles: 1, cardsWithoutPace: ['other'] });
    expect(paceEstimates({ ...s, cards: [creditCard('card', { archived: true })] }, today, 1).cardSpending).toEqual([]);
  });
});
