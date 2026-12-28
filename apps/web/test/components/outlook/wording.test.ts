import { describe, expect, it } from 'vitest';
import { addMonths, cents, referenceMonth } from '@dape/core';
import { basisInWords, markOf, missingFromEstimate, monthFrom, outflowLines, outlookHeadline, plainAmount, scenarioInWords } from '@/components/outlook/wording';
import { noTurns, outlookView as view, reais } from '../../fixtures/outlook-view';

const m = referenceMonth;
const scenario = view.atCeiling as NonNullable<typeof view.atCeiling>;

describe('outlook wording', () => {
  it('says when it runs out and when it is back', () => {
    const of = (turns: Partial<typeof view.turns>, estimate = view.estimate) => outlookHeadline({ ...view, estimate, turns: { ...view.turns, ...turns } });
    expect(outlookHeadline(view)).toBe('O dinheiro acaba em fevereiro e volta ao azul em julho');
    expect(of({ recovers: null })).toBe('O dinheiro acaba em fevereiro e não volta ao azul em 12 meses');
    expect(of({ recovers: m('2028-01') })).toContain('em janeiro de 2028');
    expect(of({ recovers: m('2027-03'), runsOutAgain: m('2027-12') })).toBe('O dinheiro acaba em fevereiro, volta ao azul em março e fica negativo de novo em dezembro');
    expect(of(noTurns)).toBe('O dinheiro não acaba nos próximos 12 meses');
    expect(of(noTurns, { ...view.estimate, hasPace: false })).toBe('Só com o que já está anotado, o dinheiro não acaba em 12 meses');
  });
  it('who is already below zero is not told the money will run out', () => {
    const of = (turns: Partial<typeof view.turns>) => outlookHeadline({ ...view, turns: { ...noTurns, alreadyNegative: true, ...turns } });
    expect(of({ recovers: m('2027-04') })).toBe('O saldo já está negativo e volta ao azul em abril');
    expect(of({})).toBe('O saldo já está negativo e não volta ao azul em 12 meses');
  });
  it('another year is always told', () => {
    expect(monthFrom(m('2027-05'), m('2027-07'))).toBe('julho');
    expect(monthFrom(m('2027-05'), m('2028-03'))).toBe('março de 2028');
  });
  it('is always called an estimate, with the period', () => {
    expect(basisInWords(view)).toBe('Saldo na conta no fim de cada mês de 2027, se você continuar gastando como agora. É uma estimativa.');
    const later = { ...view, steps: view.steps.map((s, i) => ({ ...s, referenceMonth: addMonths(m('2027-03'), i) })) };
    expect(basisInWords(later)).toContain('no fim de cada mês até fevereiro de 2028, se você');
    expect(basisInWords({ ...view, estimate: { hasPace: false, cardsWithoutPace: ['Visa'], cardsOutsideBalance: [] } })).toBe('Saldo na conta no fim de cada mês de 2027. É uma estimativa.');
  });
  it('says what the estimate leaves out', () => {
    const of = (over: Partial<typeof view.estimate>) => missingFromEstimate({ ...view.estimate, ...over });
    expect(of({})).toEqual([]);
    expect(of({ hasPace: false, cardsWithoutPace: ['Visa'] })).toEqual([expect.stringMatching(/^Faltam aqui os gastos do dia a dia.*deve ficar menor/)]);
    expect(of({ cardsWithoutPace: ['Visa', 'Elo'] })).toEqual([expect.stringMatching(/próximos gastos de Visa e Elo/)]);
    expect(of({ cardsOutsideBalance: ['Black'] })).toEqual([expect.stringMatching(/fatura de Black é paga por uma conta fora do saldo/)]);
  });
  it('the other scenario', () => {
    expect(scenarioInWords(scenario)).toBe('Se parar no teto nesta fatura: volta ao azul em junho');
    expect(scenarioInWords({ ...scenario, turns: noTurns, oneStatement: false })).toBe('Se parar no teto nestas faturas: o dinheiro não acaba');
    expect(scenarioInWords({ ...scenario, turns: { ...scenario.turns, recovers: null }, aboveCeiling: true })).toBe('Se não gastar mais nada nesta fatura: não volta ao azul em 12 meses');
    expect(scenarioInWords({ ...scenario, cardName: 'Nubank', turns: { ...scenario.turns, runsOutAgain: m('2027-12') } })).toBe('Se parar no teto na fatura de Nubank: volta ao azul em junho e fica negativo de novo em dezembro');
  });
  it('the marks of a month', () => {
    expect(['2027-01', '2027-02', '2027-04', '2027-07'].map((x) => markOf(m(x), view.marks))).toEqual([null, 'acaba', 'fundo do poço', 'volta ao azul']);
    expect(markOf(m('2027-02'), { ...view.marks, lowest: view.marks.runsOut })).toBe('acaba e fundo do poço');
  });
  it('amounts keep the sign and the cents', () => {
    expect([reais(8488), reais(-1000), cents(123_45)].map(plainAmount)).toEqual(['8.488', '−1.000', '123,45']);
  });
  it('the outflows of every month add up, and say what is an estimate', () => {
    expect(outflowLines(view.steps[3]!.parts)).toEqual([
      { label: 'Contas fixas', amount: reais(5100), basis: 'fato' }, { label: 'Parcelas', amount: reais(1128), basis: 'fato' },
      { label: 'Outros gastos do cartão, no ritmo atual', amount: reais(2392), basis: 'estimativa' },
    ]);
    for (const s of view.steps) expect(outflowLines(s.parts).reduce((t, l) => t + l.amount, 0)).toBe(s.outflows);
    expect(outflowLines({ ...view.steps[3]!.parts, debtPayments: reais(1) })).toContainEqual({ label: 'Pagamento de dívidas', amount: reais(1), basis: 'planejado' });
  });
});
