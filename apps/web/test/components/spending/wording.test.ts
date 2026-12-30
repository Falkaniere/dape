import { describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import { dayHeading, headline, itemDetail, leftInTotal, matches, periodInWords, totalInWords } from '@/components/spending/wording';
import { TODAY, itemOf, reais, spendingView as view } from '../../fixtures/spending-view';

const only = (n: number) => ({ ...view, categories: view.categories.slice(0, n) });
const category = (label: string, spent: number, ceiling: number | null) => ({
  id: label, label, spent: reais(spent), ceiling: ceiling === null ? null : reais(ceiling), left: ceiling === null ? null : reais(ceiling - spent),
});

describe('spending wording', () => {
  it('under the title: what fits in total, and who used the room of the others', () => {
    expect(leftInTotal(view)).toBe('No total, ainda cabem R$ 323 nesta fatura. Os R$ 142 a mais saem do que era das outras categorias.');
    expect(leftInTotal({ ...view, categories: [category('A', 3, 2)] })).toBe('No total, ainda cabem R$ 323 nesta fatura. Os R$ 1 a mais saem do que era das outras categorias.');
    expect(leftInTotal({ ...view, categories: ['A', 'B', 'C', 'D'].map((l) => category(l, 2, 1)) })).toContain('a mais saem do que era das outras categorias');
    expect(leftInTotal({ ...view, categories: [category('A', 1, 2)] })).toBe('No total, ainda cabem R$ 323 nesta fatura.');
    expect(leftInTotal({ ...view, left: reais(-407) })).toBe('No total, a fatura passou R$ 407 do teto.');
    expect(leftInTotal({ ...view, left: null })).toBeNull();
    expect(leftInTotal({ ...view, categories: [], statements: [...view.statements, ...view.statements] })).toBe('No total, ainda cabem R$ 323 nas faturas.');
  });
  it('the headline names who passed the ceiling', () => {
    expect(headline(view)).toBe('Mercado e Comer fora passaram do teto');
    expect(headline(only(1))).toBe('Mercado passou do teto');
    expect(headline({ ...view, categories: ['A', 'B', 'C'].map((l) => category(l, 2, 1)) })).toBe('A, B e C passaram do teto');
    expect(headline({ ...view, categories: ['A', 'B', 'C', 'D'].map((l) => category(l, 2, 1)) })).toBe('A, B e mais 2 passaram do teto');
  });
  it('without anyone above, says so or names the largest', () => {
    expect(headline({ ...view, categories: [category('A', 1, 2)] })).toBe('Nenhuma categoria passou do teto');
    expect(headline({ ...view, categories: [category('A', 1, null), category('B', 3, null)] })).toBe('B é o que mais pesa');
    expect(headline({ ...view, categories: [{ ...category('Sem categoria', 3, null), id: null }] })).toBe('Falta dizer o que são seus gastos');
    expect(headline({ ...view, categories: [] })).toBe('Nenhum gasto até agora');
  });
  it('the period: one closing, several, or the month without a card', () => {
    expect(periodInWords(view)).toBe('Fatura que fecha segunda, 25 de janeiro');
    expect(periodInWords({ ...view, statements: [{ cardName: 'Inter', closesAt: civilDate('2027-01-20') }, { cardName: 'Nubank', closesAt: civilDate('2027-01-25') }] }))
      .toBe('Faturas abertas: Inter fecha 20 de janeiro e Nubank fecha 25 de janeiro');
    expect(periodInWords({ ...view, basis: 'month', statements: [] })).toBe('Gastos de janeiro, fora do cartão');
  });
  it('the sum closes in words, with what was already paid', () => {
    expect(totalInWords(view)).toBe('Gastos R$ 2.512 + parcelas R$ 1.128 + de Irmão R$ 240 = fatura de R$ 3.880 até hoje');
    expect(totalInWords({ ...view, totals: { ...view.totals, advance: reais(880), owed: reais(3000) } })).toContain('− já pago R$ 880 = fatura de R$ 3.000');
    expect(totalInWords({ ...view, basis: 'month', people: [], totals: { spending: reais(50), installments: reais(0), thirdParties: reais(0), advance: reais(0), owed: reais(50) } }))
      .toBe('Gastos R$ 50 = R$ 50 no mês até hoje');
  });
  it('days: today, this month and another month', () => {
    expect(['2027-01-13', '2027-01-12', '2026-12-26'].map((x) => dayHeading(civilDate(x), TODAY))).toEqual(['Hoje, quarta 13', 'Terça, 12', 'Sábado, 26 de dezembro']);
  });
  it('the detail says the category, the person or the installment', () => {
    expect(itemDetail(itemOf('groceries'))).toBe('Mercado');
    expect(itemDetail(itemOf('brother'))).toBe('De Irmão');
    expect(itemDetail(itemOf('Geladeira'))).toBe('Parcela 7 de 10');
    expect(itemDetail({ ...itemOf('Geladeira'), counterpart: 'Bia' })).toBe('De Bia, parcela 7 de 10');
    expect(itemDetail({ ...itemOf('groceries'), isRefund: true })).toBe('Estorno, Mercado');
  });
  it('finds by name, category and person, whatever the case and accents', () => {
    expect(matches(itemOf('health'), ' SAUDE ')).toBe(true);
    expect(matches(itemOf('brother'), 'irmao')).toBe(true);
    expect(matches(itemOf('groceries'), 'saude')).toBe(false);
  });
});
