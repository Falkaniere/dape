import { describe, expect, it } from 'vitest';
import { cents } from '@dape/core';
import { informBalance } from '@/server/use-cases/registries/inform-balance';
import { TX, depFalse } from './fakes';

describe('informBalance', () => {
  it('records a new anchor on today\'s date', async () => {
    const { dep, lines } = depFalse();
    await informBalance(dep, TX, { idempotencyKey: 'k', type: 'balances', accountId: 'c1', debtId: null, value: cents(-15000) });
    expect(lines[0]).toMatchObject({ type: 'balances', accountId: 'c1', date: '2027-01-05', value: -15000 });
  });
});
