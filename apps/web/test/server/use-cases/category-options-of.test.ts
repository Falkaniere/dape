import { describe, expect, it } from 'vitest';
import { FIXED_CATEGORIES } from '@/categories';
import { categoryOptionsOf } from '@/server/use-cases/category-options-of';
import { nowSnapshot } from '../../fixtures/now-snapshot';

describe('categoryOptionsOf', () => {
  it('adds the categories of the ceilings and of the transactions to the fixed ones, once each', () => {
    const [t] = nowSnapshot.transactions;
    const transactions = [{ ...t!, category: 'Pets' }, { ...t!, category: null }, { ...t!, category: 'mercado' }];
    expect(categoryOptionsOf({ transactions }, [{ category: 'Pets' }, { category: 'Viagem' }]).map((o) => o.id)).toEqual([...FIXED_CATEGORIES, 'Pets', 'Viagem']);
  });
});
