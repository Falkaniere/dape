import { describe, expect, it } from 'vitest';
import { referenceMonth } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { getOutlook } from '@/server/use-cases/get-outlook';
import type { CompleteOutlook } from '@/server/use-cases/get-outlook';
import { getNow } from '@/server/use-cases/get-now';
import { TODAY, aboveCeilingSnapshot, nowSnapshot, reais } from '../../fixtures/now-snapshot';

function complete(s: Snapshot): CompleteOutlook {
  const o = getOutlook(s, TODAY);
  if (o.type !== 'complete') throw new Error(o.type);
  return o;
}

describe('getOutlook', () => {
  it('has 12 months, each starting from the balance of the previous one', () => {
    const { steps } = complete(nowSnapshot);
    expect(steps).toHaveLength(12);
    expect(steps.slice(0, 2).map((x) => [x.inflows, x.outflows, x.endBalance])).toMatchObject([[reais(8488), expect.any(Number), reais(815)], [reais(8488), reais(10192.75), reais(-889.75)]]);
    for (const [i, x] of steps.slice(1).entries()) expect(x.endBalance).toBe((steps[i]?.endBalance ?? 0) + x.inflows - x.outflows);
  });
  it('agrees with what Agora says about the month the statement is due', () => {
    expect(getNow(nowSnapshot, TODAY).highlight).toMatchObject({ pace: { monthEnd: complete(nowSnapshot).steps[1]?.endBalance } });
  });
  it('stopping at the ceiling is another line, with its own marks', () => {
    const { atCeiling, marks } = complete(nowSnapshot);
    expect(marks.runsOut?.referenceMonth).toBe('2027-02');
    expect(atCeiling?.balances.slice(0, 2).map((x) => x.endBalance)).toEqual([reais(815), 0]);
    expect(atCeiling).toMatchObject({ aboveCeiling: false, oneStatement: true, cardName: null });
  });
  it('already above the ceiling, the scenario is to stop where it is', () => {
    const { atCeiling } = complete(aboveCeilingSnapshot);
    expect(atCeiling).toMatchObject({ aboveCeiling: true });
    expect(atCeiling?.balances[1]?.endBalance).toBe(reais(-407));
  });
  it('no scenario when it changes nothing', () => {
    expect(complete({ ...nowSnapshot, incomes: nowSnapshot.incomes.map((i) => ({ ...i, amount: reais(50000) })) }).atCeiling).toBeNull();
  });
  it('says what the estimate is based on', () => {
    expect(complete(nowSnapshot).estimate).toEqual({ hasPace: true, cardsWithoutPace: [], cardsOutsideBalance: [] });
    const without = { ...nowSnapshot, statements: [], transactions: nowSnapshot.transactions.filter((t) => !t.id.startsWith('cycle') && !t.id.startsWith('paid-cycle')), installments: nowSnapshot.installments.filter((i) => !i.transactionId.startsWith('cycle')) };
    expect(complete(without).estimate).toEqual({ hasPace: false, cardsWithoutPace: ['Cartão principal'], cardsOutsideBalance: [] });
  });
  it('the reserve is told apart and never enters the balance', () => {
    expect(complete(nowSnapshot).reserve).toBe(reais(3000));
    expect(complete({ ...nowSnapshot, accounts: nowSnapshot.accounts.filter((a) => a.id !== 'reserve'), reportedBalances: nowSnapshot.reportedBalances.filter((b) => b.accountId !== 'reserve') }).reserve).toBeNull();
  });
  it('without a card it still projects; without income or a balance it asks', () => {
    const noCard = { ...nowSnapshot, cards: [], statements: [], installments: [], transactions: nowSnapshot.transactions.filter((t) => t.cardId === null && t.type !== 'statement_payment') };
    expect(complete(noCard)).toMatchObject({ atCeiling: null, steps: { length: 12 } });
    const firstSalaryLater = nowSnapshot.incomes.map((i) => ({ ...i, start: TODAY, day: 30 }));
    expect(complete({ ...noCard, incomes: firstSalaryLater }).steps[0]?.inflows).toBe(reais(8488));
    expect(getOutlook({ ...nowSnapshot, incomes: [] }, TODAY)).toEqual({ type: 'incomplete', missing: ['income'], questions: [] });
    expect(getOutlook({ ...nowSnapshot, reportedBalances: [] }, TODAY)).toMatchObject({ type: 'incomplete', missing: ['balance'] });
  });
  it('an income that brings nothing in the 12 months is no income', () => {
    const [salary] = nowSnapshot.incomes as [(typeof nowSnapshot.incomes)[number]];
    const past = { ...salary, type: 'one_off' as const, day: 5, referenceMonth: referenceMonth('2026-03') };
    const open = { ...salary, type: 'variable' as const, amount: null, floor: null };
    for (const income of [past, open]) expect(getOutlook({ ...nowSnapshot, incomes: [income] }, TODAY)).toMatchObject({ type: 'incomplete', missing: ['income'] });
  });
  it('a card paid by the reserve does not stop the projection: it only stays out of it', () => {
    const view = complete({ ...nowSnapshot, cards: nowSnapshot.cards.map((c) => ({ ...c, paymentAccountId: 'reserve' })) });
    expect(view).toMatchObject({ atCeiling: null, estimate: { hasPace: false, cardsWithoutPace: [], cardsOutsideBalance: ['Cartão principal'] } });
  });
  it('tells who is already below zero', () => {
    const owing = { ...nowSnapshot, reportedBalances: nowSnapshot.reportedBalances.map((b) => (b.accountId === 'cc' ? { ...b, amount: reais(-2000) } : b)) };
    expect(complete(owing).turns).toMatchObject({ alreadyNegative: true, runsOut: null });
    expect(complete(nowSnapshot).turns).toMatchObject({ alreadyNegative: false, runsOut: '2027-02' });
  });
});
