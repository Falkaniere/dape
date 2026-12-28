import { describe, expect, it } from 'vitest';
import { accountToday, cashToday } from '../../src/projection/cash-today';
import type { Snapshot } from '../../src/projection/snapshot';
import { R, c, checkingAccount, creditCard, d, snapshotEmpty, tx } from './helpers';

function snapshot(over: Partial<Snapshot> = {}): Snapshot {
  return {
    ...snapshotEmpty(),
    accounts: [checkingAccount(), checkingAccount('reserve', { type: 'reserve', inCash: false })],
    reportedBalances: [{ accountId: 'cc', debtId: null, date: d('2027-01-02'), amount: R(500000) }, { accountId: 'reserve', debtId: null, date: d('2027-01-02'), amount: R(900000) }],
    cards: [creditCard()],
    statements: [{ id: 'january', cardId: 'card', referenceMonth: c('2027-01'), closesAt: d('2026-12-25'), dueAt: d('2027-01-05'), reportedTotal: null }],
    transactions: [tx('market', { cardId: 'card', date: d('2026-12-10'), amount: R(120000) }), tx('pix', { accountId: 'cc', date: d('2027-01-03'), amount: R(1000) })],
    ...over,
  };
}

describe('cashToday', () => {
  it('is the reported balance with what was recorded since; a statement past its due date is not taken as paid', () => {
    expect(cashToday(snapshot(), d('2027-01-13'))).toBe(499000);
  });
  it('the recorded payment of the statement leaves the balance', () => {
    const s = snapshot();
    s.transactions.push(tx('payment', { type: 'statement_payment', accountId: 'cc', statementId: 'january', date: d('2027-01-05'), amount: R(120000) }));
    expect(cashToday(s, d('2027-01-13'))).toBe(379000);
  });
  it('is unknown without a cash account, or while one of them has no balance', () => {
    expect(cashToday(snapshot({ accounts: [] }), d('2027-01-13'))).toBeNull();
    expect(cashToday(snapshot({ accounts: [checkingAccount(), checkingAccount('other')] }), d('2027-01-13'))).toBeNull();
  });
  it('accountToday gives one account, in the cash or not', () => {
    expect(accountToday(snapshot(), 'reserve', d('2027-01-13'))).toBe(900000);
    expect(accountToday(snapshot(), 'other', d('2027-01-13'))).toBeNull();
  });
});
