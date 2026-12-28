import { describe, expect, it } from 'vitest';
import { reconcileStatement } from '../../src/reconciliation/reconcile-statement';
import { c, checkingAccount, d, tx, R, snapshotEmpty } from '../projection/helpers';

function withStatement(reportedTotal: number | null) {
  const s = snapshotEmpty();
  s.accounts.push(checkingAccount('cc'));
  s.cards.push({ id: 'cart', name: 'Itaú', closingDay: 3, dueDay: 10, paymentAccountId: 'cc', archived: false });
  s.statements.push({ id: 'f-mar', cardId: 'cart', referenceMonth: c('2027-03'), closesAt: d('2027-03-03'), dueAt: d('2027-03-10'), reportedTotal: reportedTotal === null ? null : R(reportedTotal) });
  s.transactions.push(tx('a', { type: 'expense', amount: R(30000), cardId: 'cart', date: d('2027-02-10') }));
  s.transactions.push(tx('b', { type: 'expense', amount: R(18000), cardId: 'cart', date: d('2027-02-15') }));
  s.transactions.push(tx('fora', { type: 'expense', amount: R(99999), cardId: 'cart', date: d('2027-03-20') }));
  return s;
}

describe('reconcileStatement', () => {
  it('reported 50000 and calculated 48000 → difference 2000', () => {
    expect(reconcileStatement('f-mar', withStatement(50000))).toEqual({ calculated: 48000, reported: 50000, difference: 2000 });
  });
  it('without a reported total: null difference', () => {
    expect(reconcileStatement('f-mar', withStatement(null))).toEqual({ calculated: 48000, reported: null, difference: null });
  });
  it('reported lower than calculated: negative difference', () => {
    expect(reconcileStatement('f-mar', withStatement(47000)).difference).toBe(-1000);
  });
  it('a reversal on the same statement reduces the calculated', () => {
    const s = withStatement(null);
    s.transactions.push(tx('e', { type: 'reversal', amount: R(8000), cardId: 'cart', reversedId: 'a', date: d('2027-02-20') }));
    expect(reconcileStatement('f-mar', s).calculated).toBe(40000);
  });
  it('fatura desconhecida → zeros', () => {
    expect(reconcileStatement('nao-existe', withStatement(1))).toEqual({ calculated: 0, reported: null, difference: null });
  });
});
