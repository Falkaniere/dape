import { describe, expect, it } from 'vitest';
import type { Cents } from '../../src/types/brands';
import { categoryTotals } from '../../src/statement/category-totals';
import type { StatementLine } from '../../src/statement/statement-lines';
import { R, c } from '../projection/helpers';

const line = (category: string | null, amount: number, kind: StatementLine['kind'] = 'spending'): StatementLine => ({
  transactionId: 't', cardId: 'card', referenceMonth: c('2027-02'), amount: R(amount), kind, category, counterpart: kind === 'third_party' ? 'Irmão' : null,
});
const ceilings = (o: Record<string, number>) => new Map(Object.entries(o).map(([k, v]) => [k, v as Cents]));

describe('categoryTotals', () => {
  it('compares each category with its ceiling, the ones over it first', () => {
    const r = categoryTotals([line('saude', 190), line('restaurantes', 512), line('mercado', 1000), line('mercado', 180)], ceilings({ mercado: 1100, restaurantes: 450, saude: 300 }));
    expect(r).toEqual([
      { category: 'mercado', spent: 1180, ceiling: 1100, left: -80 },
      { category: 'restaurantes', spent: 512, ceiling: 450, left: -62 },
      { category: 'saude', spent: 190, ceiling: 300, left: 110 },
    ]);
  });
  it("never counts installments or other people's purchases", () => {
    expect(categoryTotals([line('mercado', 100), line('mercado', 900, 'installment'), line('mercado', 240, 'third_party')], new Map())).toEqual([
      { category: 'mercado', spent: 100, ceiling: null, left: null },
    ]);
  });
  it('shows a category with a ceiling and nothing spent', () => {
    expect(categoryTotals([], ceilings({ 'Saída planejada do casal': 150 }))).toEqual([{ category: 'Saída planejada do casal', spent: 0, ceiling: 150, left: 150 }]);
  });
  it('spending without a category has its own line, at the end', () => {
    expect(categoryTotals([line(null, 900), line('mercado', 10)], new Map()).map((x) => x.category)).toEqual(['mercado', null]);
  });
  it('exactly at the ceiling is not over it', () => {
    expect(categoryTotals([line('mercado', 100)], ceilings({ mercado: 100 }))[0]).toMatchObject({ left: 0 });
  });
});
