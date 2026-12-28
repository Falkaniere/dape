import { describe, expect, it } from 'vitest';
import { cents, civilDate, ppm, referenceMonth } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { getFirstRun, needsFirstRun } from '@/server/use-cases/first-run/get-first-run';

const today = civilDate('2027-01-05');
const start = civilDate('2027-01-05');
const empty = (): Snapshot => ({
  accounts: [], reportedBalances: [], cards: [], statements: [], transactions: [], installments: [], bills: [], incomes: [], receivables: [], debts: [],
});
const withAccount = (): Snapshot => ({ ...empty(), accounts: [{ id: 'cc', name: 'Conta principal', type: 'checking', inCash: true, inPosition: true }] });
const income = { id: 'r', type: 'fixed' as const, amount: cents(520000), floor: null, day: 5, referenceMonth: null, start, end: null };
const bill = { id: 'a', description: 'Aluguel', amount: cents(140000), recurrence: 'monthly' as const, dueDay: 5, dueMonth: null, start, end: null };
const debt = { id: 'd', description: 'Banco X', rate: ppm(145000), plannedPayment: cents(30000), dueDay: null, priority: 0, paidOffAt: null };
const expense = (id: string, n: number, total: number, date: string) => ({
  id, type: 'expense' as const, amount: cents(total), totalAmount: cents(total), date: civilDate(date), accountId: 'cc', cardId: null, destinationAccountId: null,
  statementId: null, debtId: null, billId: null, referenceMonth: null, incomeId: null, receivableId: null, reversedId: null, nInstallments: n, source: 'manual', externalId: null, category: null, counterpart: null, description: id,
});

describe('needsFirstRun', () => {
  it('only while there is no account', () => {
    expect(needsFirstRun(empty())).toBe(true);
    expect(needsFirstRun(withAccount())).toBe(false);
  });
});

describe('getFirstRun', () => {
  it('starts at the income, with nothing recorded', () => {
    expect(getFirstRun(empty(), today)).toEqual({ accounts: [], incomes: [], debts: [], bills: [], settlement: null, initialStep: 'incomes' });
  });
  it('resumes at the first step that is still empty', () => {
    const s = { ...withAccount(), incomes: [income] };
    expect(getFirstRun(s, today).initialStep).toBe('debts');
    expect(getFirstRun({ ...s, debts: [debt] }, today).initialStep).toBe('bills');
    expect(getFirstRun({ ...s, bills: [bill] }, today).initialStep).toBe('savings');
  });
  it('describes each kind of income', () => {
    const incomes = [income, { ...income, id: 'v', type: 'variable' as const, amount: null, floor: cents(180000), day: null }, { ...income, id: 'o', type: 'one_off' as const, referenceMonth: referenceMonth('2027-02') }];
    expect(getFirstRun({ ...withAccount(), incomes }, today).incomes).toEqual([
      { id: 'r', label: 'Renda fixa', detail: 'R$ 5.200,00 todo dia 5', removal: 'income' },
      { id: 'v', label: 'Renda que varia', detail: 'no mínimo R$ 1.800,00 por mês', removal: 'income' },
      { id: 'o', label: 'Renda única', detail: 'R$ 5.200,00', removal: 'income' },
    ]);
  });
  it('describes bills by recurrence', () => {
    const bills = [bill, { ...bill, id: 'i', description: 'IPVA', recurrence: 'yearly' as const, dueDay: 20, dueMonth: 3 }, { ...bill, id: 'm', description: 'Multa', recurrence: 'once' as const }];
    expect(getFirstRun({ ...withAccount(), bills }, today).bills.map((b) => b.detail)).toEqual(['R$ 1.400,00 todo dia 5', 'R$ 1.400,00 todo ano, dia 20/3', 'R$ 1.400,00 uma vez, dia 5']);
  });
  it('debts bring installment plans, the last installment and debts with interest, without the settled ones', () => {
    const s: Snapshot = {
      ...withAccount(),
      transactions: [expense('Empréstimo', 2, 62000, '2027-01-10'), expense('Carnê', 1, 9000, '2027-01-20'), expense('Mercado', 1, 5000, '2027-01-05'), { ...expense('TV', 2, 40000, '2027-01-05'), accountId: null, cardId: 'k' }],
      installments: ['Empréstimo', 'TV'].flatMap((id) => [1, 2].map((n) => ({ transactionId: id, number: n, total: 2, amount: cents(31000), statementId: null, dueAt: civilDate(`2027-0${n}-10`), referenceMonth: referenceMonth(`2027-0${n}`) }))),
      debts: [debt, { ...debt, id: 'q', paidOffAt: today }, { ...debt, id: 'n', description: 'Sem saldo' }],
      reportedBalances: [{ accountId: null, debtId: 'd', date: today, amount: cents(300000) }],
    };
    expect(getFirstRun(s, today).debts).toEqual([
      { id: 'Empréstimo', label: 'Empréstimo', detail: '2 de R$ 310,00', removal: 'transaction' },
      { id: 'Carnê', label: 'Carnê', detail: '1 de R$ 90,00', removal: 'transaction' },
      { id: 'd', label: 'Banco X', detail: 'R$ 3.000,00 hoje, com juros', removal: 'debt' },
      { id: 'n', label: 'Sem saldo', detail: 'Sem saldo informado', removal: 'debt' },
    ]);
  });
  it('accounts bring the balance, or null when it was not reported', () => {
    const s = withAccount();
    expect(getFirstRun(s, today).accounts).toEqual([{ id: 'cc', name: 'Conta principal', balance: null }]);
    s.reportedBalances = [{ accountId: 'cc', debtId: null, date: today, amount: cents(-5000) }];
    expect(getFirstRun(s, today).accounts[0]?.balance).toBe(-5000);
  });
});
