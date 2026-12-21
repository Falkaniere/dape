import { describe, expect, it } from 'vitest';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import { cashMovements } from '../../src/projection/effects';
import { accountBalance, debtBalance } from '../../src/projection/balances';
import { checkingAccount, d, tx, R, snapshotEmpty } from './helpers';

const holidays = (year: number) => nationalBankHolidays(year);

describe('accountBalance', () => {
  it('anchor + later movements', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount());
    s.reportedBalances.push({ accountId: 'cc', debtId: null, date: d('2026-12-31'), amount: R(50000) });
    s.transactions.push(tx('r', { type: 'income', amount: R(520000), accountId: 'cc', date: d('2027-01-05') }));
    s.transactions.push(tx('a', { type: 'expense', amount: R(8490), accountId: 'cc', date: d('2027-01-06') }));
    const mov = cashMovements(s, d('2020-01-01'), d('2030-01-01'), holidays);
    expect(accountBalance(s, 'cc', d('2027-01-31'), mov)).toEqual({ ok: true, value: 561510 });
  });

  it('ignores movements up to the anchor date (already included in it)', () => {
    const s = snapshotEmpty();
    s.reportedBalances.push({ accountId: 'cc', debtId: null, date: d('2027-01-10'), amount: R(1000) });
    s.transactions.push(tx('a', { type: 'expense', amount: R(999), accountId: 'cc', date: d('2027-01-10') }));
    const mov = cashMovements(s, d('2020-01-01'), d('2030-01-01'), holidays);
    expect(accountBalance(s, 'cc', d('2027-01-31'), mov)).toEqual({ ok: true, value: 1000 });
  });

  it('uses the latest anchor ≤ until', () => {
    const s = snapshotEmpty();
    s.reportedBalances.push(
      { accountId: 'cc', debtId: null, date: d('2027-01-01'), amount: R(100) },
      { accountId: 'cc', debtId: null, date: d('2027-02-01'), amount: R(900) },
    );
    expect(accountBalance(s, 'cc', d('2027-01-15'), [])).toEqual({ ok: true, value: 100 });
    expect(accountBalance(s, 'cc', d('2027-02-15'), [])).toEqual({ ok: true, value: 900 });
  });

  it('account without an anchor → without_anchor', () => {
    expect(accountBalance(snapshotEmpty(), 'cc', d('2027-01-31'), [])).toEqual({ ok: false, error: 'without_anchor' });
  });

  it('an anchor later than the requested date does not count', () => {
    const s = snapshotEmpty();
    s.reportedBalances.push({ accountId: 'cc', debtId: null, date: d('2027-02-01'), amount: R(900) });
    expect(accountBalance(s, 'cc', d('2027-01-15'), [])).toEqual({ ok: false, error: 'without_anchor' });
  });
});

describe('debtBalance', () => {
  it('anchor minus later payments', () => {
    const s = snapshotEmpty();
    s.reportedBalances.push({ accountId: null, debtId: 'rot', date: d('2027-02-28'), amount: R(300000) });
    s.transactions.push(tx('p1', { type: 'debt_payment', amount: R(30000), accountId: 'cc', debtId: 'rot', date: d('2027-03-15') }));
    s.transactions.push(tx('p0', { type: 'debt_payment', amount: R(99999), accountId: 'cc', debtId: 'rot', date: d('2027-02-20') }));
    expect(debtBalance(s, 'rot', d('2027-03-31'))).toEqual({ ok: true, value: 270000 });
    expect(debtBalance(s, 'rot', d('2027-03-01'))).toEqual({ ok: true, value: 300000 });
  });
  it('without an anchor', () => {
    expect(debtBalance(snapshotEmpty(), 'rot', d('2027-03-31'))).toEqual({ ok: false, error: 'without_anchor' });
  });
});
