import { describe, expect, it } from 'vitest';
import { FIXED_CATEGORIES, categoryLabel, categoryOptions, resolveCategory } from '@/categories';
import { CATEGORIES } from '@/server/validation/transaction-input';

describe('categories', () => {
  it('names every category the AI may pick', () => {
    expect(FIXED_CATEGORIES).toEqual([...CATEGORIES]);
  });
  it('shows the name of a fixed category and the text of one the user created', () => {
    expect(categoryLabel('restaurantes')).toBe('Comer fora');
    expect(categoryLabel('Saída planejada do casal')).toBe('Saída planejada do casal');
  });
  it('what the user typed becomes the category that already exists, whatever the case, accents and spaces', () => {
    expect(resolveCategory(' comer  FORA ')).toBe('restaurantes');
    expect(resolveCategory('saude')).toBe('saude');
    expect(resolveCategory('Saúde')).toBe('saude');
    expect(resolveCategory('saida do casal', ['Saída do casal'])).toBe('Saída do casal');
  });
  it('anything else is a category of their own; empty, too long or "Sem categoria" is none', () => {
    expect(resolveCategory('  Presentes   de Natal ')).toBe('Presentes de Natal');
    for (const text of ['', '   ', 'x'.repeat(41), 'sem categoria']) expect(resolveCategory(text)).toBeNull();
  });
  it('the options are the fixed ones and then the user\'s own, without repeating', () => {
    const options = categoryOptions(['Viagem', 'mercado', 'Bebê', 'Viagem']);
    expect(options).toHaveLength(13);
    expect(options.slice(0, 2)).toEqual([{ id: 'mercado', label: 'Mercado' }, { id: 'restaurantes', label: 'Comer fora' }]);
    expect(options.slice(-2).map((o) => o.label)).toEqual(['Bebê', 'Viagem']);
  });
});
