import { describe, expect, it } from 'vitest';
import { addMonths, cents, referenceMonth } from '@dape/core';
import { basisInWords, markOf, missingFromEstimate, monthFrom, outflowLines, outlookHeadline, plainAmount, scenarioInWords } from '@/components/outlook/wording';
import { noMarks, outlookView as view, reais } from '../../fixtures/outlook-view';

const m = referenceMonth;
const scenario = view.atCeiling as NonNullable<typeof view.atCeiling>;

describe('outlook wording', () => {
  it('says when it runs out and when it is back', () => {
    expect(outlookHeadline(view)).toBe('O dinheiro acaba em fevereiro e volta ao azul em julho');
    expect(outlookHeadline({ ...view, marks: { ...view.marks, recovers: null } })).toBe('O dinheiro acaba em fevereiro e não volta ao azul em 12 meses');
    expect(outlookHeadline({ ...view, marks: noMarks })).toBe('O dinheiro não acaba nos próximos 12 meses');
    expect(outlookHeadline({ ...view, marks: { ...view.marks, recovers: { referenceMonth: m('2028-01'), endBalance: reais(1) } } })).toContain('em janeiro de 2028');
  });
  it('another year is always told', () => {
    expect(monthFrom(m('2027-05'), m('2027-07'))).toBe('julho');
    expect(monthFrom(m('2027-05'), m('2028-03'))).toBe('março de 2028');
  });
  it('is always called an estimate, with the period', () => {
    expect(basisInWords(view)).toBe('Saldo na conta no fim de cada mês de 2027, se você continuar gastando como agora. É uma estimativa.');
    const later = { ...view, steps: view.steps.map((s, i) => ({ ...s, referenceMonth: addMonths(m('2027-03'), i) })) };
    expect(basisInWords(later)).toContain('no fim de cada mês até fevereiro de 2028, se você');
    expect(basisInWords({ ...view, estimate: { cycles: 0, cardsWithoutPace: ['Visa'], outsideCard: false } })).toBe('Saldo na conta no fim de cada mês de 2027. É uma estimativa.');
  });
  it('says what the estimate leaves out', () => {
    expect(missingFromEstimate(view.estimate)).toBeNull();
    expect(missingFromEstimate({ cycles: 0, cardsWithoutPace: ['Visa'], outsideCard: false })).toMatch(/^Faltam aqui os gastos do dia a dia.*deve ficar menor/);
    expect(missingFromEstimate({ cycles: 2, cardsWithoutPace: ['Visa', 'Elo'], outsideCard: false })).toMatch(/próximos gastos de Visa e Elo/);
    expect(missingFromEstimate({ cycles: 0, cardsWithoutPace: [], outsideCard: true })).toBeNull();
  });
  it('the other scenario', () => {
    expect(scenarioInWords(scenario)).toBe('Se parar no teto nesta fatura: volta ao azul em junho');
    expect(scenarioInWords({ ...scenario, marks: noMarks, oneStatement: false })).toBe('Se parar no teto nestas faturas: o dinheiro não acaba');
    expect(scenarioInWords({ ...scenario, marks: { ...scenario.marks, recovers: null }, aboveCeiling: true })).toBe('Se não gastar mais nada nesta fatura: ainda não volta ao azul em 12 meses');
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
      { label: 'Contas fixas', amount: reais(5100), estimate: false }, { label: 'Parcelas', amount: reais(1128), estimate: false },
      { label: 'Outros gastos do cartão, no ritmo atual', amount: reais(2392), estimate: true },
    ]);
    for (const s of view.steps) expect(outflowLines(s.parts).reduce((t, l) => t + l.amount, 0)).toBe(s.outflows);
  });
});
