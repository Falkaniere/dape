import { describe, expect, it } from 'vitest';
import { FIRST_RUN_STEPS, isFirstRunStep, originOf } from '@/server/use-cases/first-run/steps';

describe('first run steps', () => {
  it('asks income, card, bills and balance, in this order', () => {
    expect(FIRST_RUN_STEPS).toEqual(['incomes', 'card', 'bills', 'savings']);
  });
  it('recognizes only its own names', () => {
    expect(isFirstRunStep('card')).toBe(true);
    for (const other of ['debts', '', undefined, ['card']]) expect(isFirstRunStep(other)).toBe(false);
  });
  it('knows where a single step was opened from, and ignores anything else', () => {
    expect(originOf('accounts')).toEqual({ href: '/accounts', label: 'Voltar para Contas' });
    expect(originOf('now')).toEqual({ href: '/now', label: 'Voltar para Agora' });
    for (const other of ['https://example.com', 'toString', undefined, ['now']]) expect(originOf(other)).toBeNull();
  });
});
