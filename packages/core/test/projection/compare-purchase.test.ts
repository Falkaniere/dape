import { describe, expect, it } from 'vitest';
import { comparePurchase } from '../../src/projection/compare-purchase';
import type { PurchaseIdea } from '../../src/projection/compare-purchase';
import type { Snapshot } from '../../src/projection/snapshot';
import { ppm } from '../../src/types/brands';
import { TODAY, briefEstimates, briefSnapshot, reais } from '../reference/brief-snapshot';
import { R, d } from './helpers';

const tv: PurchaseIdea = { amount: reais(1800), nInstallments: 10, rate: null, paymentMethod: { cardId: 'card' }, laterDate: null };
const compare = (over: Partial<PurchaseIdea> = {}, s: Snapshot = briefSnapshot) => {
  const r = comparePurchase(s, TODAY, briefEstimates, { ...tv, ...over });
  if (r.type !== 'complete') throw new Error(r.type);
  return { ...r, by: (kind: string) => r.options.find((o) => o.kind === kind) };
};
const richer = (amount: number): Snapshot => ({ ...briefSnapshot, reportedBalances: briefSnapshot.reportedBalances.map((b) => (b.accountId === 'cc' ? { ...b, amount: reais(amount) } : b)) });

describe('comparePurchase', () => {
  it('the TV of the brief: without it, in 10x, in full now and in full in September, with the tie of April and May', () => {
    const r = compare({ laterDate: d('2027-09-10') });
    expect(r.without).toEqual({ lowest: { months: ['2027-04'], endBalance: reais(-1318) }, turns: { alreadyNegative: false, runsOut: '2027-02', recovers: '2027-07', runsOutAgain: null } });
    expect(r.options.map((o) => o.kind)).toEqual(['installments', 'now', 'later']);
    expect(r.by('installments')).toMatchObject({ installment: reais(180), lowest: { months: ['2027-04', '2027-05'], endBalance: reais(-1858) }, turns: { recovers: '2027-08' }, worsens: true });
    expect(r.by('now')).toMatchObject({ lowest: { months: ['2027-04'], endBalance: reais(-3118) }, turns: { recovers: '2027-08' }, worsens: true, firstMonth: { referenceMonth: '2027-02' } });
    expect(r.by('later')).toMatchObject({
      lowest: { months: ['2027-04'], endBalance: reais(-1318) }, turns: { recovers: '2027-07' }, worsens: false, firstMonth: { referenceMonth: '2027-10', endBalance: reais(2762) },
    });
    expect([r.later, r.until]).toEqual(['chosen', '2027-12']);
  });
  it('without a date, later is the first month in which no month ends below zero because of it', () => {
    // Bought in June it would leave July at 918 − 1.800; bought in July, August ends with 1.946 − 1.800.
    expect(compare()).toMatchObject({ later: 'found' });
    expect(compare().by('later')).toMatchObject({ date: '2027-07-01', worsens: false, firstMonth: { referenceMonth: '2027-08', endBalance: reais(146) } });
  });
  it('says so when no month of the period fits it', () => {
    const r = compare({ amount: reais(50000) });
    expect([r.later, r.by('later')]).toEqual(['none', undefined]);
  });
  it('does not look for later when buying now makes no month worse, or when the date is not ahead', () => {
    const r = compare({}, richer(10000));
    expect([r.later, r.options.map((o) => o.kind)]).toEqual(['not_needed', ['installments', 'now']]);
    expect(r.by('now')).toMatchObject({ worsens: false, turns: { runsOut: null } });
    expect(compare({ laterDate: TODAY }).later).toBe('found');
  });
  it('paid at once has no option in installments; interest weighs only on the installments', () => {
    expect(compare({ nInstallments: 1 }).options.map((o) => o.kind)).toEqual(['now', 'later']);
    const r = compare({ rate: ppm(20_000) });
    expect(r.by('installments')?.installment).toBeGreaterThan(reais(180));
    expect(r.by('now')?.installment).toBe(reais(1800));
  });
  it('a balance already below zero has no month in which it runs out', () => {
    expect(compare({}, richer(-100)).without.turns).toMatchObject({ alreadyNegative: true, runsOut: null });
  });
  it('from an account it leaves in the month of the purchase', () => {
    expect(compare({ paymentMethod: { accountId: 'cc' } }).by('now')?.firstMonth).toEqual({ referenceMonth: '2027-01', endBalance: reais(815 - 1800) });
  });
  it('from an account, going below zero at once counts even when the month ends above zero', () => {
    const s = richer(1000);
    const later: Snapshot = { ...s, incomes: s.incomes.map((i) => ({ ...i, day: 28 })) };
    expect(compare({ amount: reais(3000), paymentMethod: { accountId: 'cc' } }, later).by('now')).toMatchObject({ worsens: true, turns: { alreadyNegative: true } });
  });
  it('a payment after the period has no first month', () => {
    expect(compare({ laterDate: d('2028-06-10') }).by('later')).toMatchObject({ firstMonth: null, worsens: false });
  });
  it('without a reported balance there is no comparison', () => {
    expect(comparePurchase({ ...briefSnapshot, reportedBalances: [] }, TODAY, briefEstimates, { ...tv, amount: R(1) }).type).toBe('incomplete');
  });
});
