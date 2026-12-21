import { describe, expect, it } from 'vitest';
import { holidaysBankingNational } from '../../src/calendar/holidays';
import { cashMovements } from '../../src/projection/effects';
import { c, checkingAccount, d, entry, installment, R, snapshotEmpty } from './helpers';

const holidays = (year: number) => holidaysBankingNational(year);
const period = [d('2026-01-01'), d('2030-12-31')] as const;
const movement = (s: ReturnType<typeof snapshotEmpty>) => cashMovements(s, period[0], period[1], holidays);

function withCard() {
  const s = snapshotEmpty();
  s.accounts.push(checkingAccount('cc'));
  s.cards.push({ id: 'cart', name: 'Itaú', dayClosing: 3, dayDueDate: 10, accountPaymentId: 'cc' });
  return s;
}

describe('cashMovements', () => {
  it('cash expense on an account: −value on the date', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount());
    s.entries.push(entry('a', { type: 'expense', value: R(8490), accountId: 'cc', date: d('2027-01-06') }));
    expect(movement(s)).toMatchObject([{ date: '2027-01-06', accountId: 'cc', value: -8490 }]);
  });

  it('receita: +valor na data', () => {
    const s = snapshotEmpty();
    s.entries.push(entry('r', { type: 'revenue', value: R(520000), accountId: 'cc', date: d('2027-01-05') }));
    expect(movement(s)).toMatchObject([{ date: '2027-01-05', accountId: 'cc', value: 520000 }]);
  });

  it('transfer: leaves the origin and enters the destination', () => {
    const s = snapshotEmpty();
    s.entries.push(entry('t', { type: 'transfer', value: R(1000), accountId: 'a', accountDestinationId: 'b', date: d('2027-01-05') }));
    const m = movement(s);
    expect(m).toHaveLength(2);
    expect(m).toEqual(expect.arrayContaining([expect.objectContaining({ accountId: 'a', value: -1000 }), expect.objectContaining({ accountId: 'b', value: 1000 })]));
  });

  it('installment expense on an account (boleto): one outflow per due date', () => {
    const s = snapshotEmpty();
    s.entries.push(entry('emp', { type: 'expense', value: R(93000), accountId: 'cc', date: d('2027-01-01'), nInstallments: 3 }));
    s.installments.push(
      { ...installment('emp', 1, 3, 31000, c('2027-01')), dueAt: d('2027-01-10') },
      { ...installment('emp', 2, 3, 31000, c('2027-02')), dueAt: d('2027-02-10') },
      { ...installment('emp', 3, 3, 31000, c('2027-03')), dueAt: d('2027-03-10') },
    );
    const m = movement(s);
    expect(m.map((x) => [x.date, x.value])).toEqual([['2027-01-10', -31000], ['2027-02-10', -31000], ['2027-03-10', -31000]]);
    expect(m.every((x) => x.category === 'installment_account')).toBe(true);
  });

  it('card purchase: no direct effect; the invoice leaves the payment account on the due date', () => {
    const s = withCard();
    s.entries.push(entry('tv', { type: 'expense', value: R(40000), cardId: 'cart', date: d('2027-02-20') }));
    expect(movement(s)).toMatchObject([{ date: '2027-03-10', accountId: 'cc', value: -40000, category: 'invoice' }]);
  });

  it('purchase in 10x on the card: 10 debits of 18000 on the invoices from 2027-03 to 2027-12', () => {
    const s = withCard();
    s.entries.push(entry('tv', { type: 'expense', value: R(180000), cardId: 'cart', date: d('2027-02-20'), nInstallments: 10 }));
    for (let i = 0; i < 10; i++) s.installments.push(installment('tv', i + 1, 10, 18000, c(`2027-${String(i + 3).padStart(2, '0')}`)));
    const m = movement(s);
    expect(m).toHaveLength(10);
    expect(m.every((x) => x.value === -18000 && x.accountId === 'cc')).toBe(true);
    expect(m.map((x) => x.date.slice(0, 7))).toEqual(['2027-03', '2027-04', '2027-05', '2027-06', '2027-07', '2027-08', '2027-09', '2027-10', '2027-11', '2027-12']);
  });

  it('a recorded invoice_payment replaces the expected debit (does not debit twice)', () => {
    const s = withCard();
    s.invoices.push({ id: 'f-mar', cardId: 'cart', period: c('2027-03'), closesAt: d('2027-03-03'), dueAt: d('2027-03-10'), totalProvided: null });
    s.entries.push(entry('tv', { type: 'expense', value: R(40000), cardId: 'cart', date: d('2027-02-20') }));
    s.entries.push(entry('pg', { type: 'payment_invoice', value: R(40000), accountId: 'cc', invoiceId: 'f-mar', date: d('2027-03-08') }));
    expect(movement(s)).toMatchObject([{ date: '2027-03-08', accountId: 'cc', value: -40000, category: 'invoice' }]);
  });

  it('a card purchase reversal credits the invoice in which the reversal falls', () => {
    const s = withCard();
    s.entries.push(entry('tv', { type: 'expense', value: R(40000), cardId: 'cart', date: d('2027-02-20') }));
    s.entries.push(entry('est', { type: 'reversal', value: R(40000), cardId: 'cart', reversesId: 'tv', date: d('2027-03-15') }));
    // purchase in Feb → March invoice (−40000); reversal on 03/15 → April invoice (+40000)
    expect(movement(s).map((x) => [x.date.slice(0, 7), x.value])).toEqual([['2027-03', -40000], ['2027-04', 40000]]);
  });

  it('a reversal of an account expense returns the value on the reversal date', () => {
    const s = snapshotEmpty();
    s.entries.push(entry('a', { type: 'expense', value: R(5000), accountId: 'cc', date: d('2027-01-06') }));
    s.entries.push(entry('e', { type: 'reversal', value: R(5000), accountId: 'cc', reversesId: 'a', date: d('2027-01-09') }));
    expect(movement(s).map((x) => x.value)).toEqual([-5000, 5000]);
  });

  it('a debt payment leaves the account', () => {
    const s = snapshotEmpty();
    s.entries.push(entry('p', { type: 'payment_debt', value: R(30000), accountId: 'cc', debtId: 'rot', date: d('2027-03-15') }));
    expect(movement(s)).toMatchObject([{ value: -30000, category: 'payment_debt' }]);
  });

  it('respects the [from, until] range', () => {
    const s = snapshotEmpty();
    s.entries.push(entry('a', { type: 'revenue', value: R(100), accountId: 'cc', date: d('2027-01-05') }));
    expect(cashMovements(s, d('2027-01-06'), d('2027-01-31'), holidays)).toEqual([]);
    expect(cashMovements(s, d('2027-01-01'), d('2027-01-04'), holidays)).toEqual([]);
  });
});
