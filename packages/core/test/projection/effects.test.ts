import { describe, expect, it } from 'vitest';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import { cashMovements } from '../../src/projection/effects';
import { c, checkingAccount, d, tx, installment, R, snapshotEmpty } from './helpers';

const holidays = (year: number) => nationalBankHolidays(year);
const period = [d('2026-01-01'), d('2030-12-31')] as const;
const mov = (s: ReturnType<typeof snapshotEmpty>) => cashMovements(s, period[0], period[1], holidays);

function withCard() {
  const s = snapshotEmpty();
  s.accounts.push(checkingAccount('cc'));
  s.cards.push({ id: 'cart', name: 'Itaú', closingDay: 3, dueDay: 10, paymentAccountId: 'cc', archived: false });
  return s;
}

describe('cashMovements', () => {
  it('paid-in-full expense on an account: −amount on the date', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount());
    s.transactions.push(tx('a', { type: 'expense', amount: R(8490), accountId: 'cc', date: d('2027-01-06') }));
    expect(mov(s)).toMatchObject([{ date: '2027-01-06', accountId: 'cc', amount: -8490 }]);
  });

  it('income: +amount on the date', () => {
    const s = snapshotEmpty();
    s.transactions.push(tx('r', { type: 'income', amount: R(520000), accountId: 'cc', date: d('2027-01-05') }));
    expect(mov(s)).toMatchObject([{ date: '2027-01-05', accountId: 'cc', amount: 520000 }]);
  });

  it('transfer: leaves the source and enters the destination', () => {
    const s = snapshotEmpty();
    s.transactions.push(tx('t', { type: 'transfer', amount: R(1000), accountId: 'a', destinationAccountId: 'b', date: d('2027-01-05') }));
    const m = mov(s);
    expect(m).toHaveLength(2);
    expect(m).toEqual(expect.arrayContaining([expect.objectContaining({ accountId: 'a', amount: -1000 }), expect.objectContaining({ accountId: 'b', amount: 1000 })]));
  });

  it('installment expense on an account (bank slip): one outflow per due date', () => {
    const s = snapshotEmpty();
    s.transactions.push(tx('emp', { type: 'expense', amount: R(93000), accountId: 'cc', date: d('2027-01-01'), nInstallments: 3 }));
    s.installments.push(
      { ...installment('emp', 1, 3, 31000, c('2027-01')), dueAt: d('2027-01-10') },
      { ...installment('emp', 2, 3, 31000, c('2027-02')), dueAt: d('2027-02-10') },
      { ...installment('emp', 3, 3, 31000, c('2027-03')), dueAt: d('2027-03-10') },
    );
    const m = mov(s);
    expect(m.map((x) => [x.date, x.amount])).toEqual([['2027-01-10', -31000], ['2027-02-10', -31000], ['2027-03-10', -31000]]);
    expect(m.every((x) => x.category === 'account_installment')).toBe(true);
  });

  it('card purchase: no direct effect; the statement leaves the payment account on the due date', () => {
    const s = withCard();
    s.transactions.push(tx('tv', { type: 'expense', amount: R(40000), cardId: 'cart', date: d('2027-02-20') }));
    expect(mov(s)).toMatchObject([{ date: '2027-03-10', accountId: 'cc', amount: -40000, category: 'statement' }]);
  });

  it('10x card purchase: 10 debits of 18000 on the statements from 2027-03 to 2027-12', () => {
    const s = withCard();
    s.transactions.push(tx('tv', { type: 'expense', amount: R(180000), cardId: 'cart', date: d('2027-02-20'), nInstallments: 10 }));
    for (let i = 0; i < 10; i++) s.installments.push(installment('tv', i + 1, 10, 18000, c(`2027-${String(i + 3).padStart(2, '0')}`)));
    const m = mov(s);
    expect(m).toHaveLength(10);
    expect(m.every((x) => x.amount === -18000 && x.accountId === 'cc')).toBe(true);
    expect(m.map((x) => x.date.slice(0, 7))).toEqual(['2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2027-09', '2027-10', '2027-11', '2027-12']);
  });

  it('a recorded statement_payment replaces the expected debit (it does not debit twice)', () => {
    const s = withCard();
    s.statements.push({ id: 'f-mar', cardId: 'cart', referenceMonth: c('2027-03'), closesAt: d('2027-03-03'), dueAt: d('2027-03-10'), reportedTotal: null });
    s.transactions.push(tx('tv', { type: 'expense', amount: R(40000), cardId: 'cart', date: d('2027-02-20') }));
    s.transactions.push(tx('pg', { type: 'statement_payment', amount: R(40000), accountId: 'cc', statementId: 'f-mar', date: d('2027-03-08') }));
    expect(mov(s)).toMatchObject([{ date: '2027-03-08', accountId: 'cc', amount: -40000, category: 'statement' }]);
  });

  it('a card purchase reversal credits the statement the reversal falls in', () => {
    const s = withCard();
    s.transactions.push(tx('tv', { type: 'expense', amount: R(40000), cardId: 'cart', date: d('2027-02-20') }));
    s.transactions.push(tx('est', { type: 'reversal', amount: R(40000), cardId: 'cart', reversedId: 'tv', date: d('2027-03-15') }));
    // purchase in Feb → March statement (−40000); reversal on 15/03 → April statement (+40000)
    expect(mov(s).map((x) => [x.date.slice(0, 7), x.amount])).toEqual([['2027-03', -40000], ['2027-04', 40000]]);
  });

  it('an account expense reversal returns the amount on the reversal date', () => {
    const s = snapshotEmpty();
    s.transactions.push(tx('a', { type: 'expense', amount: R(5000), accountId: 'cc', date: d('2027-01-06') }));
    s.transactions.push(tx('e', { type: 'reversal', amount: R(5000), accountId: 'cc', reversedId: 'a', date: d('2027-01-09') }));
    expect(mov(s).map((x) => x.amount)).toEqual([-5000, 5000]);
  });

  it('a debt payment leaves the account', () => {
    const s = snapshotEmpty();
    s.transactions.push(tx('p', { type: 'debt_payment', amount: R(30000), accountId: 'cc', debtId: 'rot', date: d('2027-03-15') }));
    expect(mov(s)).toMatchObject([{ amount: -30000, category: 'debt_payment' }]);
  });

  it('respects the range [from, until]', () => {
    const s = snapshotEmpty();
    s.transactions.push(tx('a', { type: 'income', amount: R(100), accountId: 'cc', date: d('2027-01-05') }));
    expect(cashMovements(s, d('2027-01-06'), d('2027-01-31'), holidays)).toEqual([]);
    expect(cashMovements(s, d('2027-01-01'), d('2027-01-04'), holidays)).toEqual([]);
  });
});
