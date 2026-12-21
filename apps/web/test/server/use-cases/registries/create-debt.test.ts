import { describe, expect, it } from 'vitest';
import { cents, ppm } from '@dape/core';
import { createDebt } from '@/server/use-cases/registries/create-debt';
import { TX, depFalse } from './fakes';

const base = { idempotencyKey: 'k', type: 'debts' as const, debt: 'revolving' as const, creditor: 'Itaú', rate: ppm(145000), paymentPlanned: cents(30000), dayDueDate: 15, priority: 1 };

describe('createDebt', () => {
  it('with a provided balance creates the debt and today\'s balance anchor', async () => {
    const { dep, lines } = depFalse();
    const id = await createDebt(dep, TX, { ...base, balance: cents(300000) });
    expect(id).toBe('id-1');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatchObject({ type: 'balances', debtId: 'id-1', accountId: null, date: '2027-01-05', value: 300000 });
  });
  it('without a balance creates only the debt (it stays pending in the projection)', async () => {
    const { dep, lines } = depFalse();
    await createDebt(dep, TX, { ...base, balance: null });
    expect(lines).toHaveLength(1);
  });
});
