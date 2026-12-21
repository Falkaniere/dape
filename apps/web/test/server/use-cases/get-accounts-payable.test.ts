import { describe, expect, it } from 'vitest';
import { cents, period, dateCivil } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { getAccountsPayable } from '@/server/use-cases/get-accounts-payable';

const today = dateCivil('2026-12-17');
const d = dateCivil;
const monthly = (id: string, description: string, value: number, day: number) => ({
  id, description, value: cents(value), recurrence: 'monthly' as const, dayDueDate: day, monthDueDate: null, start: d('2026-01-01'), end: null,
});
function snapshot(extra: Partial<Snapshot> = {}): Snapshot {
  return {
    accounts: [], balancesProvided: [], cards: [], invoices: [], entries: [], installments: [], receivable: [], debts: [], incomes: [],
    commitments: [monthly('electricity', 'Luz e condomínio', 31000, 18), monthly('net', 'Internet', 10000, 21), monthly('esc', 'Escola', 64000, 28),
      { ...monthly('alug', 'Aluguel', 140000, 5), start: d('2027-01-01') }, monthly('tarde', 'Seguro', 5000, 22)],
    ...extra,
  };
}
const entry = (id: string, description: string, value: number, n: number) => ({
  id, type: 'expense' as const, value: cents(value), valueTotal: cents(value), date: d('2026-10-05'), accountId: 'cc', cardId: null,
  accountDestinationId: null, invoiceId: null, debtId: null, commitmentId: null, period: null, incomeId: null, receivableId: null,
  reversesId: null, nInstallments: n, source: 'manual', idExternal: null, description,
});
const installments = (id: string, value: number, de: string, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const [a, m] = de.split('-').map(Number) as [number, number];
    const idx = (a * 12 + m - 1) + i;
    const comp = `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
    return { entryId: id, number: i + 1, total: n, value: cents(value), invoiceId: null, dueAt: d(`${comp}-10`), period: period(comp) };
  });

describe('getAccountsPayable: periods', () => {
  const r = getAccountsPayable(snapshot(), today);
  it('"Até 31 de dezembro" brings what is left in the month, with day, weekday and total', () => {
    expect(r.periods[0]?.title).toBe('Até 31 de dezembro');
    expect(r.periods[0]?.items.map((i) => [i.description, i.day, i.weekDay, i.value])).toEqual([
      ['Luz e condomínio', 18, 'sex', 31000], ['Internet', 21, 'seg', 10000], ['Seguro', 22, 'ter', 5000], ['Escola', 28, 'seg', 64000],
    ]);
    expect(r.periods[0]?.total).toBe(110000);
  });
  it('the following month is split into "Começo de janeiro" (up to the 15th) and "Fim de janeiro"', () => {
    expect(r.periods[1]?.title).toBe('Começo de janeiro');
    expect(r.periods[1]?.items.map((i) => i.description)).toEqual(['Aluguel']);
    expect(r.periods[2]?.title).toBe('Fim de janeiro');
    expect(r.periods[2]?.items.map((i) => i.description)).toEqual(['Luz e condomínio', 'Internet', 'Seguro', 'Escola']);
  });
  it('a due date on a weekend goes to the business day (and changes the displayed day)', () => {
    // 2027-01-03... rent on January 5, 2027 is a Tuesday: no change; Feb 28 is a Sunday → Mar 1
    const feb = getAccountsPayable(snapshot(), d('2027-02-10'));
    expect(feb.periods.find((p) => p.title === 'Até 28 de fevereiro')?.items.find((i) => i.description === 'Escola')).toBeUndefined();
    expect(feb.periods.find((p) => p.title.includes('março'))?.items.some((i) => i.description === 'Escola' && i.day === 1)).toBe(true);
  });
  it('already paid accounts do not appear', () => {
    const paid = { ...entry('p', 'Pagamento luz', 31000, 1), commitmentId: 'electricity', period: period('2026-12') };
    const s = snapshot({ entries: [paid] });
    expect(getAccountsPayable(s, today).periods[0]?.items.map((i) => i.description)).not.toContain('Luz e condomínio');
  });
  it('overdue and unpaid accounts leave "Até 31" and go to their own group', () => {
    const r2 = getAccountsPayable(snapshot(), d('2026-12-25'));
    expect(r2.periods.find((p) => p.title === 'Até 31 de dezembro')?.items.map((i) => i.description)).toEqual(['Escola']);
    // …but those that were due and not paid appear separately (they never vanish silently)
    expect(r2.periods[0]?.title).toBe('Já venceram e ainda não foram pagas');
    expect(r2.periods[0]?.items.map((i) => i.description)).toEqual(['Luz e condomínio', 'Internet', 'Seguro']);
  });
});

describe('obterContasAPagar: parcelas', () => {
  const s = snapshot({
    entries: [entry('cel', 'Celular', 19000, 9), entry('gel', 'Geladeira', 24000, 9), entry('emp', 'Empréstimo', 31000, 9)],
    installments: [...installments('cel', 19000, '2026-10', 9), ...installments('gel', 24000, '2026-10', 9), ...installments('emp', 31000, '2026-10', 9)],
  });
  const r = getAccountsPayable(s, today);
  it('lists each installment purchase with the installment value and the month it ends', () => {
    expect(r.installments.items.map((i) => [i.description, i.valueInstallment, i.remaining, i.endAt])).toEqual([
      ['Celular', 19000, 7, '2027-06'], ['Geladeira', 24000, 7, '2027-06'], ['Empréstimo', 31000, 7, '2027-06'],
    ]);
  });
  it('summarizes: monthly total and the month in which no installment is left', () => {
    expect(r.installments.title).toBe('Celular e mais duas');
    expect(r.installments.totalMonthly).toBe(74000);
    expect(r.installments.monthWithoutInstallments).toBe('2027-07');
  });
  it('timeline of the next 12 months shows which are still active', () => {
    expect(r.installments.timeLine).toHaveLength(12);
    expect(r.installments.timeLine[0]).toEqual({ period: '2026-12', active: ['cel', 'gel', 'emp'] });
    expect(r.installments.timeLine[7]).toEqual({ period: '2027-07', active: [] });
  });
  it('without installments: empty summary', () => {
    const empty = getAccountsPayable(snapshot(), today).installments;
    expect(empty).toMatchObject({ items: [], totalMonthly: 0, monthWithoutInstallments: null, title: '' });
  });
  it('a cash purchase (1 installment) and already settled installments do not count', () => {
    const r2 = getAccountsPayable(snapshot({ entries: [entry('a', 'À vista', 100, 1)], installments: installments('a', 100, '2026-12', 1) }), today);
    expect(r2.installments.items).toEqual([]);
  });
});
