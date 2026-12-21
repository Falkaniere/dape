import { describe, expect, it } from 'vitest';
import { cents, civilDate } from '@dape/core';
import { createIncome } from '@/server/use-cases/registry/create-income';
import { TX, depFake } from './fakes';

describe('createIncome', () => {
  it('insere a renda fixa', async () => {
    const { dep, lines } = depFake();
    await createIncome(dep, TX, {
      idempotencyKey: 'k', type: 'incomes', income: 'fixed', description: 'Salário', amount: cents(520000), floor: null, day: 5,
      referenceMonth: null, start: civilDate('2027-01-05'), end: null, accountId: 'c1',
    });
    expect(lines[0]).toMatchObject({ type: 'incomes', income: 'fixed', amount: 520000, day: 5, accountId: 'c1' });
  });
});
