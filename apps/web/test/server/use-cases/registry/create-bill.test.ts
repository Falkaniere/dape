import { describe, expect, it } from 'vitest';
import { cents, civilDate } from '@dape/core';
import { createBill } from '@/server/use-cases/registry/create-bill';
import { TX, depFake } from './fakes';

describe('createBill', () => {
  it('inserts the bill with the amount in cents', async () => {
    const { dep, lines } = depFake();
    await createBill(dep, TX, {
      idempotencyKey: 'k', type: 'bills', description: 'IPVA', amount: cents(60000), recurrence: 'yearly',
      dueDay: 20, dueMonth: 3, start: civilDate('2027-01-05'), end: null,
    });
    expect(lines[0]).toMatchObject({ type: 'bills', amount: 60000, dueMonth: 3 });
  });
});
