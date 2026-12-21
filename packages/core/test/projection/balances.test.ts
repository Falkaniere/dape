import { describe, expect, it } from 'vitest';
import { holidaysBankingNational } from '../../src/calendar/holidays';
import { cashMovements } from '../../src/projection/effects';
import { accountBalance, debtBalance } from '../../src/projection/balances';
import { checkingAccount, d, entry, R, snapshotEmpty } from './helpers';

const holidays = (year: number) => holidaysBankingNational(year);

describe('accountBalance', () => {
  it('anchor + later movements', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount());
    s.balancesProvided.push({ accountId: 'cc', debtId: null, date: d('2026-12-31'), value: R(50000) });
    s.entries.push(entry('r', { type: 'revenue', value: R(520000), accountId: 'cc', date: d('2027-01-05') }));
    s.entries.push(entry('a', { type: 'expense', value: R(8490), accountId: 'cc', date: d('2027-01-06') }));
    const movement = cashMovements(s, d('2020-01-01'), d('2030-01-01'), holidays);
    expect(accountBalance(s, 'cc', d('2027-01-31'), movement)).toEqual({ ok: true, value: 561510 });
  });

  it('ignores movements up to the anchor date (already embedded in it)', () => {
    const s = snapshotEmpty();
    s.balancesProvided.push({ accountId: 'cc', debtId: null, date: d('2027-01-10'), value: R(1000) });
    s.entries.push(entry('a', { type: 'expense', value: R(999), accountId: 'cc', date: d('2027-01-10') }));
    const movement = cashMovements(s, d('2020-01-01'), d('2030-01-01'), holidays);
    expect(accountBalance(s, 'cc', d('2027-01-31'), movement)).toEqual({ ok: true, value: 1000 });
  });

  it('uses the latest anchor ≤ until', () => {
    const s = snapshotEmpty();
    s.balancesProvided.push(
      { accountId: 'cc', debtId: null, date: d('2027-01-01'), value: R(100) },
      { accountId: 'cc', debtId: null, date: d('2027-02-01'), value: R(900) },
    );
    expect(accountBalance(s, 'cc', d('2027-01-15'), [])).toEqual({ ok: true, value: 100 });
    expect(accountBalance(s, 'cc', d('2027-02-15'), [])).toEqual({ ok: true, value: 900 });
  });

  it('an account without an anchor → without_anchor', () => {
    expect(accountBalance(snapshotEmpty(), 'cc', d('2027-01-31'), [])).toEqual({ ok: false, error: 'without_anchor' });
  });

  it('an anchor later than the requested date does not count', () => {
    const s = snapshotEmpty();
    s.balancesProvided.push({ accountId: 'cc', debtId: null, date: d('2027-02-01'), value: R(900) });
    expect(accountBalance(s, 'cc', d('2027-01-15'), [])).toEqual({ ok: false, error: 'without_anchor' });
  });
});

describe('debtBalance', () => {
  it('anchor minus later payments', () => {
    const s = snapshotEmpty();
    s.balancesProvided.push({ accountId: null, debtId: 'rot', date: d('2027-02-28'), value: R(300000) });
    s.entries.push(entry('p1', { type: 'payment_debt', value: R(30000), accountId: 'cc', debtId: 'rot', date: d('2027-03-15') }));
    s.entries.push(entry('p0', { type: 'payment_debt', value: R(99999), accountId: 'cc', debtId: 'rot', date: d('2027-02-20') }));
    expect(debtBalance(s, 'rot', d('2027-03-31'))).toEqual({ ok: true, value: 270000 });
    expect(debtBalance(s, 'rot', d('2027-03-01'))).toEqual({ ok: true, value: 300000 });
  });
  it('without an anchor', () => {
    expect(debtBalance(snapshotEmpty(), 'rot', d('2027-03-31'))).toEqual({ ok: false, error: 'without_anchor' });
  });
});
