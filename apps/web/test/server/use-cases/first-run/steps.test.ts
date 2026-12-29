import { describe, expect, it } from 'vitest';
import { FIRST_RUN_STEPS, isFirstRunStep } from '@/server/use-cases/first-run/steps';

describe('first run steps', () => {
  it('asks income, card, bills and balance, in this order', () => {
    expect(FIRST_RUN_STEPS).toEqual(['incomes', 'card', 'bills', 'savings']);
  });
  it('recognizes only its own names', () => {
    expect(isFirstRunStep('card')).toBe(true);
    for (const other of ['debts', '', undefined, ['card']]) expect(isFirstRunStep(other)).toBe(false);
  });
});
