import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { cents } from '../../src/types/brands';
import { spendingDailyForDate } from '../../src/projection/spending-daily-for-date';
import { project } from '../../src/projection/project';
import { c, checkingAccount, d, R, snapshotEmpty } from './helpers';
import { golden01 } from './goldens';

const params = { strategySurplus: 'avalanche' as const };
const exitMonth = (g: number, s = golden01()) => {
  const p = project(s, d('2027-01-01'), { ...params, spendingDaily: cents(g) });
  return p.type === 'complete' ? p.exitMonth : 'x';
};

describe('spendingDailyForDate', () => {
  it('golden 01, February target: 5440 per day (computed by hand)', () => {
    expect(spendingDailyForDate(golden01(), d('2027-01-01'), c('2027-02'), params)).toEqual({ ok: true, value: 5440 });
  });
  it('golden 01, January target: 1483 per day', () => {
    expect(spendingDailyForDate(golden01(), d('2027-01-01'), c('2027-01'), params)).toEqual({ ok: true, value: 1483 });
  });
  it('is the greatest g that still exits by the target', () => {
    const r = spendingDailyForDate(golden01(), d('2027-01-01'), c('2027-02'), params);
    if (!r.ok || r.value === null) throw new Error('esperava valor');
    expect(exitMonth(r.value)! <= '2027-02').toBe(true);
    expect(exitMonth(r.value + 1)! > '2027-02').toBe(true);
  });
  it('an impossible target returns ok(null)', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount('cc'));
    s.balancesProvided.push({ accountId: 'cc', debtId: null, date: d('2026-12-31'), value: R(-100000) });
    expect(spendingDailyForDate(s, d('2027-01-01'), c('2027-03'), params)).toEqual({ ok: true, value: null });
  });
  it('respeita o teto', () => {
    expect(spendingDailyForDate(golden01(), d('2027-01-01'), c('2027-02'), params, cents(3000))).toEqual({ ok: true, value: 3000 });
  });
  it('dados incompletos → incompleta', () => {
    const s = snapshotEmpty();
    s.accounts.push(checkingAccount('cc'));
    expect(spendingDailyForDate(s, d('2027-01-01'), c('2027-03'), params)).toEqual({ ok: false, error: 'incomplete' });
  });
  it('property: maximality for random targets', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 8 }), (monthsAhead) => {
        const target = c(`2027-${String(1 + monthsAhead).padStart(2, '0')}`);
        const r = spendingDailyForDate(golden01(), d('2027-01-01'), target, params);
        if (!r.ok) return false;
        if (r.value === null) return exitMonth(0) === null || (exitMonth(0) as string) > target;
        return (exitMonth(r.value) as string) <= target && (r.value === 100000 || (exitMonth(r.value + 1) as string | null) === null || (exitMonth(r.value + 1) as string) > target);
      }),
      { numRuns: 30 },
    );
  });
});
