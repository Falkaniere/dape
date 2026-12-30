import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../../src/projection/snapshot';
import type { SpendingEstimates } from '../../src/statement/spending-pace';
import { statementOutlook } from '../../src/statement/statement-outlook';
import { R, c, checkingAccount, creditCard, d, snapshotEmpty, tx } from '../projection/helpers';

const today = d('2027-01-13');
const NONE: SpendingEstimates = { cycles: 0, cardsWithoutPace: [], cardSpending: [], accountSpending: [] };
const salary = (day = 5) => ({ id: 'i', type: 'fixed' as const, amount: R(5000), floor: null, day, referenceMonth: null, start: d('2026-01-01'), end: null });
const rent = { id: 'b', description: 'Aluguel', amount: R(2000), recurrence: 'monthly' as const, dueDay: 15, dueMonth: null, start: d('2027-02-01'), end: null };
const spent = (amount: number, over = {}) => tx(`s${amount}`, { cardId: 'card', date: d('2027-01-10'), amount: R(amount), ...over });
const base = (over: Partial<Snapshot> = {}): Snapshot => ({
  ...snapshotEmpty(), accounts: [checkingAccount()], cards: [creditCard()], incomes: [salary()], bills: [rent],
  reportedBalances: [{ accountId: 'cc', debtId: null, date: today, amount: R(1000) }], ...over,
});
const complete = (s: Snapshot, e = NONE, at = today) => {
  const o = statementOutlook(s, at, e);
  if (o.type !== 'complete') throw new Error(o.type);
  return o;
};
const estimate = (amount: number, cardId = 'card') => ({ cardId, referenceMonth: c('2027-02'), amount: R(amount) });

describe('statementOutlook', () => {
  it('the ceiling is income + previous balance − other outflows of the month of the due date', () => {
    expect(complete(base({ transactions: [spent(1000)] }))).toMatchObject({
      referenceMonth: '2027-02', ceiling: 4000, ceilingParts: { income: 5000, previousBalance: 1000, otherOutflows: 2000 },
      current: 1000, left: 3000, daysToClose: 12, perDay: 250, projected: null,
    });
  });
  it('per day is rounded down', () => expect(complete(base({ transactions: [spent(1001)] })).perDay).toBe(249));
  it('above the ceiling there is nothing to spend per day', () => {
    expect(complete(base({ transactions: [spent(4500)] }))).toMatchObject({ left: -500, perDay: 0 });
  });
  it('the day before the closing, everything left is for today', () => {
    expect(complete(base(), NONE, d('2027-01-24'))).toMatchObject({ daysToClose: 1, perDay: 4000 });
  });
  it('the estimate closes the statement but does not change the ceiling', () => {
    expect(complete(base({ transactions: [spent(1000)] }), { ...NONE, cycles: 2, cardSpending: [estimate(3500)] })).toMatchObject({ ceiling: 4000, left: 3000, projected: 4500 });
  });
  it("someone else's purchase takes room, because the bank charges it", () => {
    expect(complete(base({ transactions: [spent(1000), spent(500, { counterpart: 'Ana' })] })).left).toBe(2500);
  });
  it('stopping at the ceiling ends the month at zero and lifts the following months', () => {
    const o = complete(base({ transactions: [spent(1000)] }), { ...NONE, cycles: 1, cardSpending: [estimate(3500)] });
    expect(o.steps.slice(0, 3).map((s) => s.endBalance)).toEqual([1000, -500, 2500]);
    expect(o.atCeiling.slice(0, 3).map((s) => s.endBalance)).toEqual([1000, 0, 3000]);
    expect(o.atCeiling[1]?.outflows).toBe(6000);
  });
  it('what was already spent above the ceiling cannot be undone', () => {
    const o = complete(base({ transactions: [spent(4500)] }), { ...NONE, cycles: 1, cardSpending: [estimate(200)] });
    expect(o.atCeiling[1]?.endBalance).toBe(-500);
  });
  it('a statement that closes below the ceiling stays as it is', () => {
    const o = complete(base({ transactions: [spent(1000)] }), { ...NONE, cycles: 1, cardSpending: [estimate(1)] });
    expect(o.atCeiling).toEqual(o.steps);
  });
  it('two cards due in the same month share one ceiling, each with its dates', () => {
    const s = base({ cards: [creditCard(), creditCard('other', { closingDay: 28, dueDay: 10 })], transactions: [spent(1000), spent(700, { cardId: 'other' })] });
    const o = complete(s);
    expect(o).toMatchObject({ ceiling: 4000, current: 1700, left: 2300, daysToClose: 15 });
    expect(o.statements.map((x) => [x.cardId, x.closesAt, x.dueAt, x.current])).toEqual([['card', '2027-01-25', '2027-02-05', 1000], ['other', '2027-01-28', '2027-02-10', 700]]);
  });
  it('a card that already closed takes room of the ceiling, without being an open statement', () => {
    const s = base({ cards: [creditCard(), creditCard('other', { closingDay: 12, dueDay: 5 })], transactions: [spent(1000), spent(700, { cardId: 'other' })] });
    expect(complete(s)).toMatchObject({ current: 1700, left: 2300, statements: [{ cardId: 'card' }] });
  });
  it('warns when the income arrives after the due date', () => {
    const late = base({ incomes: [salary(20)], reportedBalances: [{ accountId: 'cc', debtId: null, date: d('2027-01-21'), amount: R(1000) }], transactions: [spent(1500)] });
    expect(complete(late, NONE, d('2027-01-21'))).toMatchObject({ ceiling: 4000, dueDateShortfall: 500 });
    expect(complete(base({ transactions: [spent(1500)] })).dueDateShortfall).toBe(0);
  });
  it('an income later in the current month does arrive before the due date', () => {
    expect(complete(base({ incomes: [salary(20)], transactions: [spent(1500)] })).dueDateShortfall).toBe(0);
  });
  it('a statement due this month counts from the balance of today', () => {
    const s = base({ cards: [creditCard('card', { closingDay: 14, dueDay: 25 })], bills: [{ ...rent, start: d('2027-01-01') }], reportedBalances: [{ accountId: 'cc', debtId: null, date: today, amount: R(5000) }], transactions: [spent(1000)] });
    expect(complete(s)).toMatchObject({ referenceMonth: '2027-01', ceiling: 3000, ceilingParts: { income: 0, previousBalance: 5000, otherOutflows: 2000 }, left: 2000 });
  });
  const february = { id: 'f', cardId: 'card', referenceMonth: c('2027-02'), closesAt: d('2027-01-25'), dueAt: d('2027-02-05'), reportedTotal: null };
  const advance = (date: string) => tx('pay', { type: 'statement_payment', accountId: 'cc', statementId: 'f', date: d(date), amount: R(100) });
  it.each(['2026-12-30', '2027-01-10'])('an advance on %s does not move the statement to another month nor settle it', (date) => {
    const o = complete(base({ statements: [february], transactions: [spent(1000), advance(date)] }));
    expect(o).toMatchObject({ referenceMonth: '2027-02', current: 900, left: 3100, statements: [{ current: 900 }] });
  });
  it('a statement already paid this month is an outflow, not part of what is on the statement', () => {
    const s = base({
      cards: [creditCard('card', { closingDay: 18, dueDay: 28 }), creditCard('paid', { closingDay: 2, dueDay: 12 })], bills: [],
      reportedBalances: [{ accountId: 'cc', debtId: null, date: d('2027-01-10'), amount: R(3000) }],
      statements: [{ ...february, id: 'jan', cardId: 'paid', referenceMonth: c('2027-01'), closesAt: d('2027-01-02'), dueAt: d('2027-01-12') }],
      transactions: [spent(500), spent(1000, { cardId: 'paid', date: d('2026-12-20') }), tx('pay', { type: 'statement_payment', accountId: 'cc', statementId: 'jan', date: d('2027-01-12'), amount: R(1000) })],
    });
    expect(complete(s)).toMatchObject({ current: 500, ceiling: 2000, left: 1500, ceilingParts: { previousBalance: 3000, otherOutflows: 1000 }, currentParts: { spending: 500 } });
  });
  it('an advance paid after the reported balance is already out of the statement', () => {
    const o = complete(base({
      statements: [february], transactions: [spent(1000), spent(300, { counterpart: 'Ana' }), advance('2027-01-12')],
      reportedBalances: [{ accountId: 'cc', debtId: null, date: d('2027-01-11'), amount: R(1000) }],
    }));
    expect(o).toMatchObject({ current: 1200, currentParts: { spending: 900, installments: 0, thirdParties: 300, people: ['Ana'] } });
  });
  it('says how much of the ceiling is an estimate, in the month and before it', () => {
    const accountSpending = [{ referenceMonth: c('2027-01'), amount: R(150) }, { referenceMonth: c('2027-02'), amount: R(400) }];
    expect(complete(base(), { ...NONE, accountSpending })).toMatchObject({
      ceiling: 3450, ceilingParts: { previousBalance: 850, otherOutflows: 2400 }, estimatedInCeiling: { previousBalance: 150, otherOutflows: 400 },
    });
  });
  it('spending above the ceiling, or at a pace above it, is not a shortfall of the due date', () => {
    expect(complete(base({ bills: [{ ...rent, dueDay: 1 }], transactions: [spent(4500)] })).dueDateShortfall).toBe(0);
    expect(complete(base({ bills: [{ ...rent, dueDay: 1 }], transactions: [spent(1000)] }), { ...NONE, cycles: 1, cardSpending: [estimate(9000)] }).dueDateShortfall).toBe(0);
  });
  it('the estimate of closing is only of the open statements, not of the next one that leaves in the same month', () => {
    const s = base({ cards: [creditCard('card', { closingDay: 20, dueDay: 31 })] });
    const both = { ...NONE, cycles: 1, cardSpending: [{ ...estimate(1000), referenceMonth: c('2027-02') }, { ...estimate(2000), referenceMonth: c('2027-03') }] };
    expect(complete(s, both, d('2027-02-15')).projected).toBe(1000);
  });
  it('a card whose account is gone blocks the number instead of offering room', () => {
    const s = base({ cards: [creditCard(), creditCard('orphan', { paymentAccountId: 'gone' })], transactions: [spent(4500, { cardId: 'orphan' })] });
    expect(statementOutlook(s, today, NONE)).toEqual({ type: 'missing', missing: ['card_account'] });
  });
  it('a card paid from an account outside the cash does not enter the ceiling nor the due date', () => {
    const s = base({
      accounts: [checkingAccount(), checkingAccount('reserve', { type: 'reserve', inCash: false })],
      reportedBalances: [...base().reportedBalances, { accountId: 'reserve', debtId: null, date: today, amount: R(1) }],
      cards: [creditCard(), creditCard('other', { paymentAccountId: 'reserve' })], transactions: [spent(1000), spent(700, { cardId: 'other' })],
    });
    expect(complete(s, { ...NONE, cycles: 1, cardSpending: [estimate(9000, 'other')] })).toMatchObject({ current: 1000, left: 3000, dueDateShortfall: 0, statements: [{ cardId: 'card' }] });
  });
  it('says what is missing', () => {
    expect(statementOutlook(snapshotEmpty(), today, NONE)).toEqual({ type: 'missing', missing: ['card', 'income', 'balance'] });
    expect(statementOutlook(base({ cards: [creditCard('card', { archived: true })] }), today, NONE)).toEqual({ type: 'missing', missing: ['card'] });
    expect(statementOutlook(base({ reportedBalances: [] }), today, NONE)).toEqual({ type: 'missing', missing: ['balance'] });
  });
  it('a debt without data blocks the number, with the question', () => {
    const debts = [{ id: 'x', description: 'Empréstimo', rate: null, plannedPayment: null, dueDay: null, priority: 1, paidOffAt: null }];
    expect(statementOutlook(base({ debts }), today, NONE).type).toBe('incomplete');
  });
});
