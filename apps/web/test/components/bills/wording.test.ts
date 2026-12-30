import { describe, expect, it } from 'vitest';
import { addDays, civilDate, referenceMonth } from '@dape/core';
import type { Payable, Ppm } from '@dape/core';
import {
  balanceNote, billsHeadline, billsSubtitle, debtLines, differentAmountNote, otherMonthSummary, paidSummary, payableName, payableNote, payableTitle, planProgress, rangeInWords, reliefDetail, reliefHeadline,
} from '@/components/bills/wording';
import { TODAY, billsView as view, reais } from '../../fixtures/bills-view';

const m = referenceMonth;
const january = m('2027-01');
const [power] = view.current.unpaid as [Payable];
const statement: Payable = { ...power, kind: 'statement', name: 'Nubank', amount: reais(700) };
const [fridge] = view.installments.plans as [(typeof view.installments.plans)[number]];

describe('bills wording', () => {
  it('the title says how much is left in the month', () => {
    expect(billsHeadline(view.current, TODAY)).toBe('R$ 430 ainda vencem em janeiro');
    expect(billsSubtitle(view.current)).toBe('Contas de janeiro que ainda não foram pagas');
    expect(billsHeadline(view.current, civilDate('2027-01-16'))).toBe('R$ 430 para pagar em janeiro');
    expect(billsHeadline({ ...view.current, unpaid: [] }, TODAY)).toBe('Tudo pago em janeiro');
    expect(billsHeadline({ ...view.current, unpaid: [], paid: [] }, TODAY)).toBe('Nada a pagar em janeiro');
    expect(billsSubtitle({ ...view.current, unpaid: [] })).toBe('Nenhuma conta de janeiro em aberto.');
  });
  it('the folded lines say how many and how much', () => {
    expect(paidSummary({ ...view.current, paid: view.current.paid.filter((p) => p.kind === 'bill'), paidTotal: reais(4670) })).toBe('Pagas em janeiro: 3, R$ 4.670');
    expect(otherMonthSummary(view.next, 'next')).toMatch(/^A pagar em fevereiro: \d, R\$ /);
    expect(otherMonthSummary({ ...view.previous, unpaid: [power], unpaidTotal: power.amount }, 'previous')).toBe('Sem pagamento anotado em dezembro: 1, R$ 245');
    expect(otherMonthSummary({ ...view.next, unpaid: [] }, 'next')).toBe('Pagas em fevereiro: 0, R$ 0');
  });
  it('a note only where the day is not enough', () => {
    const at = (days: number) => payableNote({ ...power, dueAt: addDays(TODAY, days) }, TODAY);
    expect([-3, -1, 0, 1, 3, 4].map(at)).toEqual(['Venceu há 3 dias', 'Venceu ontem', 'Vence hoje', 'Vence amanhã', 'Vence em 3 dias', null]);
    expect(payableNote({ ...statement, openUntil: civilDate('2027-01-20') }, TODAY)).toBe('Fatura aberta até 20 de janeiro, valor até agora');
    expect(payableNote({ ...power, kind: 'installment' }, TODAY)).toBe('Parcela que sai da conta no dia');
    expect(payableNote({ ...power, kind: 'debt', dueAt: null }, TODAY)).toBe('Pagamento planejado da dívida');
    expect(payableNote({ ...power, kind: 'installment', thirdParties: power.amount }, TODAY)).toBe('Compra de outra pessoa, sai da conta no dia');
    expect(payableNote({ ...statement, thirdParties: reais(240) }, TODAY)).toBe('Vence em 2 dias. R$ 240 são de outras pessoas');
    expect(payableNote({ ...statement, alreadyPaid: reais(500) }, TODAY)).toBe('Vence em 2 dias. Você já pagou R$ 500, falta esse valor');
    expect(payableName(statement)).toBe('Fatura Nubank');
  });
  it('a statement from a month that is over says which one it is', () => {
    const late: Payable = { ...statement, referenceMonth: m('2026-12'), dueAt: civilDate('2026-12-07') };
    expect(payableNote(late, TODAY)).toBe('Venceu em 7 de dezembro');
    expect([late, statement, { ...power, dueAt: civilDate('2026-12-07') }].map((p) => payableTitle(p, TODAY))).toEqual(['Fatura Nubank de dezembro', 'Fatura Nubank', 'Luz']);
  });
  it('says whether the balance changes with the payment', () => {
    const account = { id: 'cc', name: 'Conta', balanceDate: TODAY };
    expect(balanceNote(addDays(TODAY, 1), account)).toBe('Sai do saldo de Conta.');
    expect(balanceNote(TODAY, account)).toContain('foi informado em 13 de janeiro e fica como está');
    expect(balanceNote(TODAY, { ...account, balanceDate: null })).toBeNull();
    expect(balanceNote(TODAY, undefined)).toBeNull();
  });
  it('a statement paid only in part, or in excess, is never silent', () => {
    expect(differentAmountNote(statement, reais(500))).toContain('Ficam R$ 200 em aberto');
    expect(differentAmountNote(statement, reais(500), true)).toContain('O app tem R$ 200 a mais do que o banco cobrou');
    expect(differentAmountNote(statement, reais(750))).toContain('São R$ 50 a mais');
    expect(differentAmountNote(statement, reais(700))).toBeNull();
    expect(differentAmountNote(statement, null)).toBeNull();
    expect(differentAmountNote(power, reais(1))).toBeNull();
  });
  it('the relief: when, how much and which plans end', () => {
    expect(reliefHeadline(view.installments, january)).toBe('A partir de junho, você paga R$ 848 a menos por mês');
    expect(reliefDetail(view.installments, january)).toBe('Geladeira e Notebook acabam em maio. Em fevereiro as parcelas somam R$ 1.128; falta pagar R$ 5.352.');
    expect(reliefDetail(view.installments, m('2027-02'))).toContain('Neste mês as parcelas somam');
    const ending = (n: number) => ({ ...view.installments, relief: { referenceMonth: m('2027-06'), amount: reais(1), ending: Array.from({ length: n }, () => fridge) } });
    expect(reliefDetail(ending(1), january)).toContain('Geladeira acaba em maio.');
    expect(reliefDetail(ending(4), january)).toContain('Geladeira, Geladeira e mais 2 acabam em maio.');
    const none = { ...view.installments, relief: null, ranges: [], byMonth: [] };
    expect([reliefHeadline(none, january), reliefDetail(none, january)]).toEqual(['Parcelas', '']);
  });
  it('each plan and each stretch of months, with the year when it is another one', () => {
    expect(planProgress(fridge, january)).toEqual({ charged: '6 de 10 já cobradas', left: 'Faltam 4, acaba em maio' });
    expect(planProgress({ ...fridge, remaining: 1, endsAt: m('2028-02') }, january)).toEqual({ charged: '9 de 10 já cobradas', left: 'Falta 1, acaba em fevereiro de 2028' });
    expect(rangeInWords({ from: m('2027-02'), to: m('2027-05'), amount: reais(1) }, january)).toBe('Fevereiro a maio');
    expect(rangeInWords({ from: m('2028-02'), to: m('2028-02'), amount: reais(1) }, january)).toBe('Fevereiro de 2028');
  });
  it('a debt: the cost of a month, when it ends and what is missing', () => {
    const debt = {
      id: 'd', name: 'x', balance: reais(1000), balanceDate: civilDate('2027-01-02'), rate: 80_000 as Ppm, monthInterest: reais(80), plannedPayment: reais(300), endsAt: m('2028-03'), neverEnds: false,
    };
    expect(debtLines(debt, january)).toEqual(['Saldo informado em 2 de janeiro.', 'Juros de 8% ao mês: cerca de R$ 80 por mês.', 'Pagando R$ 300 por mês, acaba em março de 2028. É uma estimativa.']);
    expect(debtLines({ ...debt, endsAt: null, neverEnds: true }, january)[2]).toContain('não acaba');
    expect(debtLines({ ...debt, balanceDate: null, monthInterest: null, plannedPayment: null, endsAt: null }, january)).toEqual(['Falta o saldo desta dívida.', 'Juros de 8% ao mês.', 'Falta quanto você planeja pagar por mês.']);
    expect(debtLines({ ...debt, rate: null, monthInterest: null, endsAt: null }, january).slice(1)).toEqual(['Falta a taxa de juros.', 'Você planeja pagar R$ 300 por mês.']);
  });
});
