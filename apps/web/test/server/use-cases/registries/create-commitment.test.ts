import { describe, expect, it } from 'vitest';
import { cents, dateCivil } from '@dape/core';
import { createCommitment } from '@/server/use-cases/registries/create-commitment';
import { TX, depFalse } from './fakes';

describe('createCommitment', () => {
  it('inserts the commitment with the value in cents', async () => {
    const { dep, lines } = depFalse();
    await createCommitment(dep, TX, {
      idempotencyKey: 'k', type: 'commitments', description: 'IPVA', value: cents(60000), recurrence: 'yearly',
      dayDueDate: 20, monthDueDate: 3, start: dateCivil('2027-01-05'), end: null,
    });
    expect(lines[0]).toMatchObject({ type: 'commitments', value: 60000, monthDueDate: 3 });
  });
});
