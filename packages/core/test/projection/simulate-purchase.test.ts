import { describe, expect, it } from 'vitest';
import { cents, ppm } from '../../src/types/brands';
import { applyPurchaseSimulated, simulatePurchase } from '../../src/projection/simulate-purchase';
import { project } from '../../src/projection/project';
import type { Snapshot } from '../../src/projection/snapshot';
import { d, R } from './helpers';
import { golden01 } from './goldens';

const params = { spendingDaily: cents(5000), strategySurplus: 'avalanche' as const };
const today = d('2027-01-01');

function golden01WithCard(): Snapshot {
  const s = golden01();
  s.cards.push({ id: 'cart', name: 'Itaú', dayClosing: 3, dayDueDate: 10, accountPaymentId: 'cc' });
  return s;
}
const tv = { value: R(180000), nInstallments: 10, rate: null, method: { cardId: 'cart' }, date: d('2027-01-20') };

function steps(s: Snapshot) {
  const p = project(s, today, params);
  if (p.type !== 'complete') throw new Error('incomplete');
  return p.steps;
}

describe('simulatePurchase', () => {
  it('1,800 TV in 10x without interest on the card: position drops 180000 in the purchase month and cash loses 18000 per month', () => {
    const s = golden01WithCard();
    const before = steps(s);
    const after = steps(applyPurchaseSimulated(s, tv));
    expect((after[0]?.positionEndMonth ?? 0) - (before[0]?.positionEndMonth ?? 0)).toBe(-180000);
    const deltaCash = after.map((x, i) => x.cashEndMonth - (before[i]?.cashEndMonth ?? 0));
    // purchase on 01/20 → invoices from Feb to Nov (10 periods)
    expect(deltaCash[0]).toBe(0);
    for (let i = 1; i <= 10; i++) expect(deltaCash[i]! - deltaCash[i - 1]!).toBe(-18000);
    expect(deltaCash[11]! - deltaCash[10]!).toBe(0);
  });

  it('compares before and after: the exit is delayed', () => {
    const r = simulatePurchase(golden01WithCard(), today, params, tv);
    if (!r.ok) throw new Error('incomplete');
    expect(r.value.before.exitMonth).toBe('2027-02');
    expect(r.value.after.exitMonth).not.toBe('2027-02');
    expect(r.value.deltaMonths).toBeGreaterThan(0);
    expect(r.value.before.spendingDailyMaxForExitMonth).toBe(5440);
    expect((r.value.after.spendingDailyMaxForExitMonth ?? 0)).toBeLessThan(5440);
  });

  it('a purchase with interest uses the Price table (larger total value)', () => {
    const s = golden01WithCard();
    const withInterest = applyPurchaseSimulated(s, { ...tv, rate: ppm(19900) });
    expect(withInterest.entries.at(-1)?.valueTotal).toBe(200280);
    expect(withInterest.installments.filter((p) => p.entryId === 'simulation')).toHaveLength(10);
  });

  it('a cash purchase on an account leaves the account on the date', () => {
    const s = golden01WithCard();
    const v = applyPurchaseSimulated(s, { value: R(10000), nInstallments: 1, rate: null, method: { accountId: 'cc' }, date: d('2027-01-20') });
    expect(v.entries.at(-1)).toMatchObject({ type: 'expense', accountId: 'cc', valueTotal: 10000, date: '2027-01-20' });
    expect(steps(v)[0]?.cashEndMonth).toBe((steps(s)[0]?.cashEndMonth ?? 0) - 10000);
  });

  it('does not change the original snapshot', () => {
    const s = golden01WithCard();
    const copy = JSON.stringify(s);
    simulatePurchase(s, today, params, tv);
    expect(JSON.stringify(s)).toBe(copy);
  });

  it('dados incompletos → incompleta', () => {
    const s = golden01WithCard();
    s.balancesProvided = [];
    expect(simulatePurchase(s, today, params, tv)).toEqual({ ok: false, error: 'incomplete' });
  });
});
