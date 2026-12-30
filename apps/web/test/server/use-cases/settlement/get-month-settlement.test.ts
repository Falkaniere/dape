import { describe, expect, it } from 'vitest';
import { cents, civilDate, referenceMonth } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { getMonthSettlement } from '@/server/use-cases/settlement/get-month-settlement';

const today = civilDate('2026-12-28');
const start = civilDate('2026-12-27');
const bill = (id: string, dueDay: number) => ({ id, description: id, amount: cents(1000), recurrence: 'monthly' as const, dueDay, dueMonth: null, start, end: null });
const salary = (day: number) => ({ id: 'salary', type: 'fixed' as const, amount: cents(850000), floor: null, day, referenceMonth: null, start, end: null });
const snapshot = (over: Partial<Snapshot> = {}): Snapshot => ({
  accounts: [{ id: 'cc', name: 'Conta', type: 'checking', inCash: true, inPosition: true }],
  reportedBalances: [{ accountId: 'cc', debtId: null, date: civilDate('2026-12-27'), amount: cents(5000) }],
  cards: [], statements: [], transactions: [], installments: [], bills: [], incomes: [], receivables: [], debts: [], ...over,
});
const linked = (over: object) => ({ id: 't', type: 'expense', billId: null, incomeId: null, referenceMonth: referenceMonth('2026-12'), totalAmount: cents(1000), date: start, ...over }) as unknown as Snapshot['transactions'][number];

describe('getMonthSettlement', () => {
  it('lists the unpaid bills of the month and the income still expected, with the day each would be recorded', () => {
    expect(getMonthSettlement(snapshot({ bills: [bill('late', 30), bill('rent', 10)], incomes: [salary(30)] }), today)).toEqual({
      balanceDate: '2026-12-27', needsAnswer: true, outdatedBalances: [],
      items: [
        { id: 'rent', type: 'bill', description: 'rent', amount: 1000, date: '2026-12-10', settledOn: '2026-12-10', accountId: 'cc' },
        { id: 'late', type: 'bill', description: 'late', amount: 1000, date: '2026-12-30', settledOn: '2026-12-27', accountId: 'cc' },
        { id: 'salary', type: 'income', description: 'Renda', amount: 850000, date: '2026-12-30', settledOn: '2026-12-27', accountId: 'cc' },
      ],
    });
  });
  it('only a bill due up to the balance needs an answer', () => {
    expect(getMonthSettlement(snapshot({ bills: [bill('late', 30)] }), today)?.needsAnswer).toBe(false);
    expect(getMonthSettlement(snapshot({ incomes: [salary(30)] }), today)?.needsAnswer).toBe(false);
  });
  it('leaves out what is already recorded and the income the balance already has', () => {
    const s = snapshot({ bills: [bill('rent', 10)], incomes: [salary(5)], transactions: [linked({ billId: 'rent' })] });
    expect(getMonthSettlement(s, today)).toBeNull();
    expect(getMonthSettlement(snapshot({ incomes: [salary(30)], transactions: [linked({ type: 'income', incomeId: 'salary' })] }), today)).toBeNull();
  });
  it('a variable income with floor 0 has nothing to record', () => {
    expect(getMonthSettlement(snapshot({ incomes: [{ ...salary(1), type: 'variable', amount: null, floor: cents(0), day: null }] }), today)).toBeNull();
  });
  it('asks nothing without a balance reported in this month, or while an account has none', () => {
    const bills = [bill('rent', 10)];
    expect(getMonthSettlement(snapshot({ bills }), civilDate('2027-01-15'))).toBeNull();
    expect(getMonthSettlement(snapshot({ bills, reportedBalances: [] }), today)).toBeNull();
    const second = { id: 'b', name: 'Outra', type: 'checking' as const, inCash: true, inPosition: true };
    expect(getMonthSettlement(snapshot({ bills, accounts: [...snapshot().accounts, second] }), today)).toBeNull();
  });

  const card = { id: 'card', name: 'Nubank', closingDay: 10, dueDay: 20, paymentAccountId: 'cc', archived: false };
  const statement = { id: 'dec', cardId: 'card', referenceMonth: referenceMonth('2026-12'), closesAt: civilDate('2026-12-10'), dueAt: civilDate('2026-12-20'), reportedTotal: null };
  const purchase = (date: string) => ({ ...linked({ id: `p-${date}`, cardId: 'card', accountId: null, date: civilDate(date), totalAmount: cents(70000), nInstallments: 1, reversedId: null, statementId: null, counterpart: null, category: null, source: 'manual' }) });

  it('asks about the card statement of the month that is closed and has no payment', () => {
    const s = snapshot({ cards: [card], statements: [statement], transactions: [purchase('2026-12-05'), purchase('2026-12-15')], bills: [bill('rent', 22)] });
    expect(getMonthSettlement(s, today)).toMatchObject({
      needsAnswer: true,
      items: [
        { id: 'dec', type: 'statement', description: 'Fatura Nubank', amount: 70000, date: '2026-12-21', settledOn: '2026-12-21', accountId: 'cc' },
        { id: 'rent' },
      ],
    });
  });
  it('a closed statement still to be due may have been paid early; one that was open on the day of the balance may not', () => {
    const late = { ...card, dueDay: 30 };
    const s = (closesAt: string) => snapshot({ cards: [late], statements: [{ ...statement, closesAt: civilDate(closesAt), dueAt: civilDate('2026-12-30') }], transactions: [purchase('2026-12-05')] });
    expect(getMonthSettlement(s('2026-12-10'), today)).toMatchObject({ needsAnswer: false, items: [{ id: 'dec', settledOn: '2026-12-27' }] });
    expect(getMonthSettlement(s('2026-12-27'), today)).toBeNull();
  });
  it('a late statement of another month is asked about too, unless it is from before the first balance', () => {
    const november = { ...statement, id: 'nov', referenceMonth: referenceMonth('2026-11'), closesAt: civilDate('2026-11-10'), dueAt: civilDate('2026-11-23') };
    const s = snapshot({ cards: [card], statements: [november], transactions: [purchase('2026-11-05')] });
    expect(getMonthSettlement(s, today)).toBeNull();
    const known = { ...s, reportedBalances: [{ accountId: 'cc', debtId: null, date: civilDate('2026-11-20'), amount: cents(1) }, ...s.reportedBalances] };
    expect(getMonthSettlement(known, today)).toMatchObject({ needsAnswer: true, items: [{ id: 'nov', date: '2026-11-23', settledOn: '2026-11-23' }] });
  });
  it('a paid statement is not asked about', () => {
    const paid = linked({ type: 'statement_payment', statementId: 'dec', accountId: 'cc', date: civilDate('2026-12-20'), totalAmount: cents(70000) });
    expect(getMonthSettlement(snapshot({ cards: [card], statements: [statement], transactions: [purchase('2026-12-05'), paid] }), today)).toBeNull();
  });

  const accounts = [...snapshot().accounts, { id: 'b', name: 'B', type: 'checking' as const, inCash: true, inPosition: true }, { id: 'r', name: 'R', type: 'reserve' as const, inCash: false, inPosition: true }];
  const balancesOn = (first: string, second: string) => [['cc', first], ['b', second]].map(([accountId, date]) => ({ accountId: accountId as string, debtId: null, date: civilDate(date as string), amount: cents(1) }));

  it('with balances of the same day, asks normally and ignores accounts outside the cash', () => {
    const s = snapshot({ bills: [bill('rent', 10)], accounts, reportedBalances: balancesOn('2026-12-27', '2026-12-27') });
    expect(getMonthSettlement(s, today)).toMatchObject({ balanceDate: '2026-12-27', outdatedBalances: [], items: [{ id: 'rent' }] });
  });
  it('with balances of different days, no answer would be safe: asks for the balances of today instead', () => {
    const s = snapshot({ bills: [bill('rent', 10)], accounts, reportedBalances: balancesOn('2026-12-01', '2026-12-28') });
    expect(getMonthSettlement(s, today)).toMatchObject({ needsAnswer: true, items: [], outdatedBalances: [{ id: 'cc', name: 'Conta' }] });
    const both = snapshot({ bills: [bill('rent', 10)], accounts, reportedBalances: balancesOn('2026-12-01', '2026-12-27') });
    expect(getMonthSettlement(both, today)?.outdatedBalances.map((a) => a.id)).toEqual(['cc', 'b']);
  });
  it('a salary that may be in only one of the balances also needs them updated', () => {
    const s = snapshot({ incomes: [salary(5)], accounts, reportedBalances: balancesOn('2026-12-01', '2026-12-28') });
    expect(getMonthSettlement(s, today)).toMatchObject({ needsAnswer: true, outdatedBalances: [{ id: 'cc' }] });
    const later = snapshot({ incomes: [salary(30)], accounts, reportedBalances: balancesOn('2026-12-01', '2026-12-28') });
    expect(getMonthSettlement(later, today)?.needsAnswer).toBe(false);
  });
});
