import { describe, expect, it } from 'vitest';
import { cents, ppm } from '../../src/types/brands';
import { applySimulatedPurchase } from '../../src/projection/apply-simulated-purchase';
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

describe('applySimulatedPurchase', () => {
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

  it('creates the statements it enters, as recording does, and keeps the known ones', () => {
    const s = golden01WithCard();
    const once = applySimulatedPurchase(s, { ...tv, nInstallments: 2 });
    expect(once.statements.map((f) => [f.referenceMonth, f.closesAt, f.dueAt])).toEqual([['2027-02', '2027-02-03', '2027-02-10'], ['2027-03', '2027-03-03', '2027-03-10']]);
    expect(applySimulatedPurchase({ ...s, statements: once.statements }, { ...tv, nInstallments: 2 }).statements).toHaveLength(2);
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

  it('for someone else, it carries who owes it', () => {
    expect(applySimulatedPurchase(golden01WithCard(), { ...tv, counterpart: 'Irmão' }).transactions.at(-1)?.counterpart).toBe('Irmão');
  });

  it('does not change the original snapshot', () => {
    const s = golden01WithCard();
    const copy = JSON.stringify(s);
    applySimulatedPurchase(s, tv);
    expect(JSON.stringify(s)).toBe(copy);
  });
});
