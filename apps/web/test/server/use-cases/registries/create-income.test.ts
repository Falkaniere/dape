import { describe, expect, it } from 'vitest';
import { cents, dateCivil } from '@dape/core';
import { createIncome } from '@/server/use-cases/registries/create-income';
import { TX, depFalse } from './fakes';

describe('createIncome', () => {
  it('insere a renda fixa', async () => {
    const { dep, lines } = depFalse();
    await createIncome(dep, TX, {
      idempotencyKey: 'k', type: 'incomes', income: 'fixed', description: 'Salário', value: cents(520000), floor: null, day: 5,
      period: null, start: dateCivil('2027-01-05'), end: null, accountId: 'c1',
    });
    expect(lines[0]).toMatchObject({ type: 'incomes', income: 'fixed', value: 520000, day: 5, accountId: 'c1' });
  });
});
