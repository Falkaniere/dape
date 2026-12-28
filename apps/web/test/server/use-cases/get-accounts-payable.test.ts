import { describe, expect, it } from 'vitest';
import { cents, referenceMonth, civilDate } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { getAccountsPayable, nextBill } from '@/server/use-cases/get-accounts-payable';

const today = civilDate('2026-12-17');
const d = civilDate;
const monthly = (id: string, description: string, amount: number, day: number) => ({
  id, description, amount: cents(amount), recurrence: 'monthly' as const, dueDay: day, dueMonth: null, start: d('2026-01-01'), end: null,
});
function snapshot(extra: Partial<Snapshot> = {}): Snapshot {
  return {
    accounts: [], reportedBalances: [], cards: [], statements: [], transactions: [], installments: [], receivables: [], debts: [], incomes: [],
    bills: [monthly('luz', 'Luz e condomínio', 31000, 18), monthly('net', 'Internet', 10000, 21), monthly('esc', 'Escola', 64000, 28),
      { ...monthly('alug', 'Aluguel', 140000, 5), start: d('2027-01-01') }, monthly('tarde', 'Seguro', 5000, 22)],
    ...extra,
  };
}
const tx = (id: string, description: string, amount: number, n: number) => ({
  id, type: 'expense' as const, amount: cents(amount), totalAmount: cents(amount), date: d('2026-10-05'), accountId: 'cc', cardId: null,
  destinationAccountId: null, statementId: null, debtId: null, billId: null, referenceMonth: null, incomeId: null, receivableId: null,
  reversedId: null, nInstallments: n, source: 'manual', externalId: null, category: null, counterpart: null, description,
});
const installments = (id: string, amount: number, de: string, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const [a, m] = de.split('-').map(Number) as [number, number];
    const idx = (a * 12 + m - 1) + i;
    const comp = `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
    return { transactionId: id, number: i + 1, total: n, amount: cents(amount), statementId: null, dueAt: d(`${comp}-10`), referenceMonth: referenceMonth(comp) };
  });

describe('getAccountsPayable: periods', () => {
  const r = getAccountsPayable(snapshot(), today);
  it('"Até 31 de dezembro" brings what is left in the month, with day, weekday and total', () => {
    expect(r.periods[0]?.title).toBe('Até 31 de dezembro');
    expect(r.periods[0]?.items.map((i) => [i.description, i.day, i.weekDay, i.amount])).toEqual([
      ['Luz e condomínio', 18, 'sex', 31000], ['Internet', 21, 'seg', 10000], ['Seguro', 22, 'ter', 5000], ['Escola', 28, 'seg', 64000],
    ]);
    expect(r.periods[0]?.total).toBe(110000);
  });
  it('the following month is split into "Começo de janeiro" (until the 15th) and "Fim de janeiro"', () => {
    expect(r.periods[1]?.title).toBe('Começo de janeiro');
    expect(r.periods[1]?.items.map((i) => i.description)).toEqual(['Aluguel']);
    expect(r.periods[2]?.title).toBe('Fim de janeiro');
    expect(r.periods[2]?.items.map((i) => i.description)).toEqual(['Luz e condomínio', 'Internet', 'Seguro', 'Escola']);
  });
  it('a weekend due date moves to the business day (and changes the displayed day)', () => {
    // 2027-01-03... rent on 5 January 2027 is a Tuesday: no change; 28/02 is a Sunday → 01/03
    const fev = getAccountsPayable(snapshot(), d('2027-02-10'));
    expect(fev.periods.find((p) => p.title === 'Até 28 de fevereiro')?.items.find((i) => i.description === 'Escola')).toBeUndefined();
    expect(fev.periods.find((p) => p.title.includes('março'))?.items.some((i) => i.description === 'Escola' && i.day === 1)).toBe(true);
  });
  it('already paid bills do not appear', () => {
    const paid = { ...tx('p', 'Pagamento luz', 31000, 1), billId: 'luz', referenceMonth: referenceMonth('2026-12') };
    const s = snapshot({ transactions: [paid] });
    expect(getAccountsPayable(s, today).periods[0]?.items.map((i) => i.description)).not.toContain('Luz e condomínio');
  });
  it('overdue unpaid bills leave "Até 31" and go to their own group', () => {
    const r2 = getAccountsPayable(snapshot(), d('2026-12-25'));
    expect(r2.periods.find((p) => p.title === 'Até 31 de dezembro')?.items.map((i) => i.description)).toEqual(['Escola']);
    // …but those that came due and were not paid appear separately (they never vanish silently)
    expect(r2.periods[0]?.title).toBe('Já venceram e ainda não foram pagas');
    expect(r2.periods[0]?.items.map((i) => i.description)).toEqual(['Luz e condomínio', 'Internet', 'Seguro']);
  });
});

describe('nextBill', () => {
  it('is the nearest unpaid bill, with the days left', () => {
    expect(nextBill(getAccountsPayable(snapshot(), today))).toMatchObject({ description: 'Luz e condomínio', daysLeft: 1 });
  });
  it('an overdue bill comes first', () => {
    expect(nextBill(getAccountsPayable(snapshot(), d('2026-12-25')))).toMatchObject({ description: 'Luz e condomínio', daysLeft: -7 });
  });
  it('without bills there is none', () => {
    expect(nextBill(getAccountsPayable(snapshot({ bills: [] }), today))).toBeNull();
  });
});

describe('obterContasAPagar: parcelas', () => {
  const s = snapshot({
    transactions: [tx('cel', 'Celular', 19000, 9), tx('gel', 'Geladeira', 24000, 9), tx('emp', 'Empréstimo', 31000, 9)],
    installments: [...installments('cel', 19000, '2026-10', 9), ...installments('gel', 24000, '2026-10', 9), ...installments('emp', 31000, '2026-10', 9)],
  });
  const r = getAccountsPayable(s, today);
  it('lists each installment purchase with the installment amount and the month it ends', () => {
    expect(r.installments.items.map((i) => [i.description, i.installmentAmount, i.remaining, i.endAt])).toEqual([
      ['Celular', 19000, 7, '2027-06'], ['Geladeira', 24000, 7, '2027-06'], ['Empréstimo', 31000, 7, '2027-06'],
    ]);
  });
  it('summarizes: monthly total and the month when no installment is left', () => {
    expect(r.installments.title).toBe('Celular e mais duas');
    expect(r.installments.monthlyTotal).toBe(74000);
    expect(r.installments.monthWithoutInstallments).toBe('2027-07');
  });
  it('timeline of the next 12 months shows who is still active', () => {
    expect(r.installments.timeline).toHaveLength(12);
    expect(r.installments.timeline[0]).toEqual({ referenceMonth: '2026-12', active: ['cel', 'gel', 'emp'] });
    expect(r.installments.timeline[7]).toEqual({ referenceMonth: '2027-07', active: [] });
  });
  it('without installments: empty summary', () => {
    const empty = getAccountsPayable(snapshot(), today).installments;
    expect(empty).toMatchObject({ items: [], monthlyTotal: 0, monthWithoutInstallments: null, title: '' });
  });
  it('a cash purchase (1 installment) and already settled installments are not included', () => {
    const r2 = getAccountsPayable(snapshot({ transactions: [tx('a', 'À vista', 100, 1)], installments: installments('a', 100, '2026-12', 1) }), today);
    expect(r2.installments.items).toEqual([]);
  });
});
