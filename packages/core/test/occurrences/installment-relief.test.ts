import { describe, expect, it } from 'vitest';
import type { InstallmentPlan, InstallmentPlans } from '../../src/occurrences/installment-plans';
import { installmentPlans } from '../../src/occurrences/installment-plans';
import { installmentRelief, monthRanges } from '../../src/occurrences/installment-relief';
import { R, c } from '../projection/helpers';
import { TODAY, briefSnapshot, reais } from '../reference/brief-snapshot';

const plan = (transactionId: string, endsAt: string): InstallmentPlan => ({
  transactionId, description: transactionId, cardId: 'card', nextNumber: 1, count: 3, amount: R(100), remaining: 3, remainingAmount: R(300), endsAt: c(endsAt),
});
const plans = (over: Partial<InstallmentPlans>): InstallmentPlans => ({ plans: [], byMonth: [], drops: [], remainingAmount: R(0), ...over });

describe('installmentRelief', () => {
  it('the example: R$ 848 a month from June, when two plans end', () => {
    const p = installmentPlans(briefSnapshot, TODAY);
    expect(installmentRelief(p)).toMatchObject({ referenceMonth: '2027-06', amount: reais(848), ending: [{ transactionId: 'Geladeira' }, { transactionId: 'Notebook' }] });
    expect(monthRanges(p)).toEqual([
      { from: '2027-02', to: '2027-05', amount: reais(1128) }, { from: '2027-06', to: '2027-08', amount: reais(280) },
    ]);
  });
  it('a cent of rounding is not the relief: the biggest drop is, and the first of two equal ones', () => {
    const drops = [{ referenceMonth: c('2027-02'), amount: R(1) }, { referenceMonth: c('2027-04'), amount: R(100) }, { referenceMonth: c('2027-07'), amount: R(100) }];
    expect(installmentRelief(plans({ drops, plans: [plan('a', '2027-03'), plan('b', '2027-06')] }))).toMatchObject({ referenceMonth: '2027-04', ending: [{ transactionId: 'a' }] });
  });
  it('no installments, no relief', () => {
    expect(installmentRelief(plans({}))).toBeNull();
    expect(monthRanges(plans({}))).toEqual([]);
  });
});
