import { describe, expect, it } from 'vitest';
import { cents, ppm } from '../../src/types/brands';
import { applySimulatedPurchase, simulatePurchase } from '../../src/projection/simulate-purchase';
import { project } from '../../src/projection/project';
import type { Snapshot } from '../../src/projection/snapshot';
import { d, R } from './helpers';
import { golden01 } from './goldens';

const params = { dailySpending: cents(5000), surplusStrategy: 'avalanche' as const };
const today = d('2027-01-01');

function golden01WithCard(): Snapshot {
  const s = golden01();
  s.cards.push({ id: 'cart', name: 'Itaú', closingDay: 3, dueDay: 10, paymentAccountId: 'cc', archived: false });
  return s;
}
const tv = { amount: R(180000), nInstallments: 10, rate: null, paymentMethod: { cardId: 'cart' }, date: d('2027-01-20') };

function steps(s: Snapshot) {
  const p = project(s, today, params);
  if (p.type !== 'complete') throw new Error('incomplete');
  return p.steps;
}

describe('simulatePurchase', () => {
  it('1,800 TV in 10x without interest on the card: position drops 180000 in the purchase month and cash loses 18000 per month', () => {
    const s = golden01WithCard();
    const before = steps(s);
    const after = steps(applySimulatedPurchase(s, tv));
    expect((after[0]?.monthEndPosition ?? 0) - (before[0]?.monthEndPosition ?? 0)).toBe(-180000);
    const deltaCash = after.map((x, i) => x.monthEndCash - (before[i]?.monthEndCash ?? 0));
    // purchase on 20/01 → statements from Feb to Nov (10 reference months)
    expect(deltaCash[0]).toBe(0);
    for (let i = 1; i <= 10; i++) expect(deltaCash[i]! - deltaCash[i - 1]!).toBe(-18000);
    expect(deltaCash[11]! - deltaCash[10]!).toBe(0);
  });

  it('compares before and after: the exit slips', () => {
    const r = simulatePurchase(golden01WithCard(), today, params, tv);
    if (!r.ok) throw new Error('incomplete');
    expect(r.value.before.exitMonth).toBe('2027-02');
    expect(r.value.after.exitMonth).not.toBe('2027-02');
    expect(r.value.deltaMonths).toBeGreaterThan(0);
    expect(r.value.before.maxDailySpendingForExitMonth).toBe(5440);
    expect((r.value.after.maxDailySpendingForExitMonth ?? 0)).toBeLessThan(5440);
  });

  it('reports how much is missing in the first month with negative cash', () => {
    const s = golden01WithCard();
    const r = simulatePurchase(s, today, params, { ...tv, amount: R(9000000), nInstallments: 1 });
    if (!r.ok) throw new Error('incomplete');
    const first = steps(applySimulatedPurchase(s, { ...tv, amount: R(9000000), nInstallments: 1 })).find((x) => x.monthEndCash < 0)!;
    expect(r.value.shortfall).toMatchObject({ referenceMonth: first.referenceMonth, amount: -first.monthEndCash });
    const fine = simulatePurchase(s, today, { ...params, dailySpending: cents(0) }, { ...tv, amount: R(100), nInstallments: 1 });
    expect(fine.ok && fine.value.shortfall).toBeNull();
  });

  it('a month that was already short is blamed on the purchase only when the purchase makes it worse', () => {
    const s = golden01WithCard();
    const alreadyShort = { ...params, dailySpending: cents(10000) };
    const p = project(s, today, alreadyShort);
    if (p.type !== 'complete') throw new Error('incomplete');
    const january = p.steps[0]!;
    expect(january.monthEndCash).toBeLessThan(0);
    // Card purchase: it only weighs from the February statement on, so January stays exactly as short as before.
    const onCard = simulatePurchase(s, today, alreadyShort, tv);
    if (!onCard.ok) throw new Error('incomplete');
    const february = p.steps[1]!;
    expect(onCard.value.shortfall).toEqual({
      referenceMonth: '2027-02', amount: -(february.monthEndCash - 18000), amountBefore: Math.max(0, -february.monthEndCash),
    });
    const onAccount = simulatePurchase(s, today, alreadyShort, { ...tv, nInstallments: 1, paymentMethod: { accountId: 'cc' } });
    expect(onAccount.ok && onAccount.value.shortfall).toEqual({
      referenceMonth: '2027-01', amount: -january.monthEndCash + 180000, amountBefore: -january.monthEndCash,
    });
  });

  it('a purchase with interest uses the Price table (larger total amount)', () => {
    const s = golden01WithCard();
    const withInterest = applySimulatedPurchase(s, { ...tv, rate: ppm(19900) });
    expect(withInterest.transactions.at(-1)?.totalAmount).toBe(200280);
    expect(withInterest.installments.filter((p) => p.transactionId === 'simulation')).toHaveLength(10);
  });

  it('a paid-in-full purchase on an account leaves the account on the date', () => {
    const s = golden01WithCard();
    const v = applySimulatedPurchase(s, { amount: R(10000), nInstallments: 1, rate: null, paymentMethod: { accountId: 'cc' }, date: d('2027-01-20') });
    expect(v.transactions.at(-1)).toMatchObject({ type: 'expense', accountId: 'cc', totalAmount: 10000, date: '2027-01-20' });
    expect(steps(v)[0]?.monthEndCash).toBe((steps(s)[0]?.monthEndCash ?? 0) - 10000);
  });

  it('does not change the original snapshot', () => {
    const s = golden01WithCard();
    const copy = JSON.stringify(s);
    simulatePurchase(s, today, params, tv);
    expect(JSON.stringify(s)).toBe(copy);
  });

  it('incomplete data → incomplete', () => {
    const s = golden01WithCard();
    s.reportedBalances = [];
    expect(simulatePurchase(s, today, params, tv)).toEqual({ ok: false, error: 'incomplete' });
  });
});
