import { describe, expect, it } from 'vitest';
import type { ReferenceMonth, SpendingHabits } from '@dape/core';
import { habitsText } from '@/components/spending/habits-wording';
import type { CardHabits } from '@/server/use-cases/spending/get-habits';
import { reais } from '../../fixtures/now-snapshot';

const m = (x: string) => x as ReferenceMonth;
const habits: SpendingHabits = {
  months: [m('2026-11'), m('2026-12'), m('2027-01')], perCycle: reais(1000), total: reais(3000), uncategorized: reais(100), firstWeek: reais(1400),
  categories: [['mercado', 1500], ['restaurantes', 800], ['transporte', 400], ['lazer', 200]].map(([category, x]) => ({ category: category as string, amount: reais(x as number) })),
  recurring: [{ description: 'Netflix', amount: reais(39.9) }],
};
const card = (over: Partial<CardHabits> = {}): CardHabits => ({ cardName: 'Visa', statements: 3, missing: [], perCycle: reais(1000), habits, ...over });
const monthEnd = { referenceMonth: m('2027-02'), endBalance: reais(-50) };

describe('habitsText', () => {
  it('says what happened, and the estimate apart', () => {
    expect(habitsText({ cards: [card()], monthEnd })).toBe([
      'Faturas de novembro, dezembro e janeiro (Visa):',
      '• Gasto típico: R$ 1.000 por fatura, sem contar parcelas.',
      '• Onde mais pesou, na soma das 3: Mercado R$ 1.500, Comer fora R$ 800 e Transporte R$ 400.',
      '• Ainda sem categoria: R$ 100.',
      '• Nos primeiros 7 dias de cada fatura: R$ 1.400 dos R$ 3.000 gastos.',
      '• Aparece nas 3 com valor parecido: Netflix R$ 39,90.',
      '',
      'Estimativa: se continuar assim, fevereiro termina em −R$ 50.',
    ].join('\n'));
  });
  it('leaves out what there is nothing to say about', () => {
    const t = habitsText({ cards: [card({ habits: { ...habits, categories: [], uncategorized: reais(0), total: reais(0), firstWeek: reais(0), recurring: [] } })], monthEnd: null });
    expect(t.split('\n')).toHaveLength(2);
  });
  it('lists at most 5 repeated charges and counts the others', () => {
    const recurring = Array.from({ length: 7 }, (_, i) => ({ description: `S${i}`, amount: reais(10) }));
    expect(habitsText({ cards: [card({ habits: { ...habits, recurring } })], monthEnd: null })).toContain('S4 R$ 10 e mais 2.');
  });
  it.each([[1, 'com base em 1 fatura.', 'Com mais 2 faturas fechadas'], [2, 'com base em 2 faturas.', 'Com mais 1 fatura fechada,']])('with %i it says how many are missing', (statements, base, missing) => {
    const t = habitsText({ cards: [card({ statements, habits: null })], monthEnd });
    expect(t).toContain(base);
    expect(t).toContain(missing);
    expect(t).not.toContain('Onde mais pesou');
  });
  it('with one missing in the middle it says which', () => {
    expect(habitsText({ cards: [card({ habits: null, missing: [m('2026-12')] })], monthEnd })).toContain('Falta a fatura de dezembro para ver o seu padrão.');
    expect(habitsText({ cards: [card({ habits: null, missing: [m('2026-10'), m('2026-12')] })], monthEnd })).toContain('Faltam as faturas de outubro e dezembro');
  });
  it('without a complete statement, or without a card, there is no estimate', () => {
    expect(habitsText({ cards: [card({ statements: 0, perCycle: null, habits: null })], monthEnd })).toBe('Visa: ainda não há uma fatura fechada completa para estimar seus gastos.');
    expect(habitsText({ cards: [], monthEnd })).toContain('falta cadastrar um cartão');
  });
});
