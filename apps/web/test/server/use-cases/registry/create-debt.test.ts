import { describe, expect, it } from 'vitest';
import { cents, ppm } from '@dape/core';
import { createDebt } from '@/server/use-cases/registry/create-debt';
import { TX, depFake } from './fakes';

const base = { idempotencyKey: 'k', type: 'debts' as const, debt: 'revolving' as const, creditor: 'Itaú', rate: ppm(145000), plannedPayment: cents(30000), dueDay: 15, priority: 1 };

describe('createDebt', () => {
  it('with a reported balance, creates the debt and today\'s balance anchor', async () => {
    const { dep, lines } = depFake();
    const id = await createDebt(dep, TX, { ...base, balance: cents(300000) });
    expect(id).toBe('id-1');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatchObject({ type: 'balances', debtId: 'id-1', accountId: null, date: '2027-01-05', amount: 300000 });
  });
  it('without a balance, creates only the debt (stays pending in the projection)', async () => {
    const { dep, lines } = depFake();
    await createDebt(dep, TX, { ...base, balance: null });
    expect(lines).toHaveLength(1);
  });
});
