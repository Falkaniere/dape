import { describe, expect, it } from 'vitest';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import { calculatedStatements } from '../../src/projection/effects';
import type { Snapshot } from '../../src/projection/snapshot';
import { statementLines } from '../../src/statement/statement-lines';
import { R, c, creditCard, d, installment, snapshotEmpty, tx } from '../projection/helpers';

const lines = (s: Snapshot) => statementLines(s, nationalBankHolidays);
const base = (over: Partial<Snapshot>): Snapshot => ({ ...snapshotEmpty(), cards: [creditCard()], ...over });

describe('statementLines', () => {
  it('a purchase paid in full is spending, on the statement of its date and with its category', () => {
    const s = base({ transactions: [tx('t', { cardId: 'card', date: d('2027-01-10'), amount: R(5000), category: 'mercado' })] });
    expect(lines(s)).toEqual([{ transactionId: 't', cardId: 'card', referenceMonth: '2027-02', amount: 5000, kind: 'spending', category: 'mercado', counterpart: null }]);
  });
  it('an installment purchase gives one line per installment', () => {
    const s = base({
      transactions: [tx('t', { cardId: 'card', amount: R(3000), nInstallments: 2 })],
      installments: [installment('t', 1, 2, 1500, c('2027-02')), installment('t', 2, 2, 1500, c('2027-03'))],
    });
    expect(lines(s).map((l) => [l.kind, l.referenceMonth, l.amount])).toEqual([['installment', '2027-02', 1500], ['installment', '2027-03', 1500]]);
  });
  it('a purchase in full stored with its single installment is still spending', () => {
    const s = base({ transactions: [tx('t', { cardId: 'card', amount: R(900) })], installments: [installment('t', 1, 1, 900, c('2027-04'))] });
    expect(lines(s)).toMatchObject([{ kind: 'spending', referenceMonth: '2027-04' }]);
  });
  it("someone else's purchase is never spending, not even in installments", () => {
    const s = base({
      transactions: [tx('a', { cardId: 'card', date: d('2027-01-10'), counterpart: 'Irmão' }), tx('b', { cardId: 'card', nInstallments: 2, counterpart: 'Irmão' })],
      installments: [installment('b', 1, 2, 500, c('2027-02'))],
    });
    expect(lines(s).map((l) => l.kind)).toEqual(['third_party', 'third_party']);
  });
  it('a reversal credits the kind and the category of the original purchase', () => {
    const s = base({
      transactions: [
        tx('t', { cardId: 'card', date: d('2027-01-10'), amount: R(5000), category: 'mercado' }),
        tx('r', { type: 'reversal', reversedId: 't', date: d('2027-01-12'), amount: R(2000) }),
      ],
    });
    expect(lines(s)[1]).toMatchObject({ transactionId: 'r', amount: -2000, kind: 'spending', category: 'mercado', referenceMonth: '2027-02' });
  });
  it('ignores account expenses and reversals without the original', () => {
    const s = base({ transactions: [tx('t', { accountId: 'cc' }), tx('r', { type: 'reversal', reversedId: 'gone' })] });
    expect(lines(s)).toEqual([]);
  });
  it('the lines add up to the total of the calculated statement', () => {
    const s = base({ transactions: [tx('a', { cardId: 'card', date: d('2027-01-10'), amount: R(700) }), tx('b', { cardId: 'card', date: d('2027-01-11'), amount: R(300), counterpart: 'Ana' })] });
    expect(calculatedStatements(s, nationalBankHolidays).map((x) => x.total)).toEqual([1000]);
  });
});
