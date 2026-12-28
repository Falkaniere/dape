import { describe, expect, it } from 'vitest';
import {
  applySimulatedPurchase, balanceOutlook, categoryTotals, installmentPlans, nationalBankHolidays, openStatement, outlookMarks,
  payingIncome, statementBreakdown, statementLines, statementOutlook,
} from '../../src/index';
import type { OutlookStep, Snapshot } from '../../src/index';
import { d } from '../projection/helpers';
import { TODAY, briefEstimates, briefSnapshot, categoryCeilings, reais } from './brief-snapshot';

const outlook = (s: Snapshot = briefSnapshot) => {
  const o = statementOutlook(s, TODAY, briefEstimates);
  if (o.type !== 'complete') throw new Error(o.type);
  return o;
};
const inReais = (steps: readonly OutlookStep[], field: 'endBalance' | 'inflows' | 'outflows') => steps.map((s) => s[field] / 100);
const openLines = statementLines(briefSnapshot, nationalBankHolidays).filter((l) => l.referenceMonth === '2027-02');

describe('reference: the example of the redesign brief', () => {
  it('the open statement: closing, due date and the income that pays it', () => {
    expect(openStatement(briefSnapshot, briefSnapshot.cards[0]!, TODAY, nationalBankHolidays)).toMatchObject({ closesAt: '2027-01-25', dueAt: '2027-02-05', daysToClose: 12 });
    expect(payingIncome(briefSnapshot, d('2027-02-05'))).toMatchObject({ date: '2027-02-05', amount: reais(8488) });
  });
  it('what the statement is made of', () => {
    expect(statementBreakdown(openLines)).toEqual({
      spending: reais(2512), installments: reais(1128), thirdParties: [{ counterpart: 'Irmão', amount: reais(240) }], thirdPartyTotal: reais(240), total: reais(3880),
    });
  });
  it('the ceiling, how much still fits and how much per day', () => {
    expect(outlook()).toMatchObject({
      ceiling: reais(4203), ceilingParts: { income: reais(8488), previousBalance: reais(815), otherOutflows: reais(5100) },
      current: reais(3880), left: reais(323), perDay: reais(26.91), projected: reais(5203), dueDateShortfall: 0,
    });
  });
  it('the categories, the ones above the ceiling first', () => {
    expect(categoryTotals(openLines, categoryCeilings).map((t) => [t.category, t.spent / 100, (t.left ?? 0) / 100])).toEqual([
      ['mercado', 1180, -80], ['restaurantes', 512, -62], ['outros', 340, 115], ['transporte', 290, 90], ['saude', 190, 110], ['Saída planejada do casal', 0, 150],
    ]);
  });
  it('the 12 months, at the current pace', () => {
    const { steps } = outlook();
    expect(inReais(steps, 'inflows')).toEqual(Array.from({ length: 12 }, () => 8488));
    expect(inReais(steps, 'outflows')).toEqual([10637, 10303, 8674, 8620, 8308, 7460, 7460, 7460, 7180, 7180, 7180, 9300]);
    expect(inReais(steps, 'endBalance')).toEqual([815, -1000, -1186, -1318, -1138, -110, 918, 1946, 3254, 4562, 5870, 5058]);
  });
  it('runs out in February, is lowest in April and is back in July', () => {
    expect(outlookMarks(outlook().steps)).toMatchObject({ runsOut: { referenceMonth: '2027-02' }, lowest: { referenceMonth: '2027-04' }, recovers: { referenceMonth: '2027-07' } });
  });
  it('stopping at the ceiling, it is back in June', () => {
    const { atCeiling } = outlook();
    expect(inReais(atCeiling, 'endBalance')).toEqual([815, 0, -186, -318, -138, 890, 1918, 2946, 4254, 5562, 6870, 6058]);
    expect(outlookMarks(atCeiling).recovers).toMatchObject({ referenceMonth: '2027-06' });
  });
  it('installments: what is left and the months with relief', () => {
    const plans = installmentPlans(briefSnapshot, TODAY);
    expect(plans.remainingAmount).toBe(reais(5352));
    expect(plans.byMonth[0]).toEqual({ referenceMonth: '2027-02', amount: reais(1128) });
    expect(plans.drops).toEqual([{ referenceMonth: '2027-06', amount: reais(848) }, { referenceMonth: '2027-09', amount: reais(280) }]);
    expect(plans.plans.map((p) => [p.description, p.nextNumber, p.count, p.endsAt])).toEqual([['Geladeira', 7, 10, '2027-05'], ['Notebook', 9, 12, '2027-05'], ['Curso', 5, 11, '2027-08']]);
  });
  it('the TV: in 10 installments, in full now or in full in September', () => {
    const after = (nInstallments: number, date = TODAY) => {
      const o = balanceOutlook(applySimulatedPurchase(briefSnapshot, { amount: reais(1800), nInstallments, rate: null, paymentMethod: { cardId: 'card' }, date }), TODAY, briefEstimates);
      if (o.type !== 'complete') throw new Error('incomplete');
      return { steps: o.steps, marks: outlookMarks(o.steps) };
    };
    const inTen = after(10);
    expect(inReais(inTen.steps, 'endBalance').slice(3, 5)).toEqual([-1858, -1858]);
    expect(inTen.marks).toMatchObject({ lowest: { referenceMonth: '2027-04', endBalance: reais(-1858) }, recovers: { referenceMonth: '2027-08' } });
    expect(after(1).marks).toMatchObject({ lowest: { referenceMonth: '2027-04', endBalance: reais(-3118) }, recovers: { referenceMonth: '2027-08' } });
    expect(after(1, d('2027-09-10')).steps[9]).toMatchObject({ referenceMonth: '2027-10', endBalance: reais(2762) });
  });
});
