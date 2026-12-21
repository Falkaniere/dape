import { describe, expect, it } from 'vitest';
import { cents } from '@dape/core';
import { reportBalance } from '@/server/use-cases/registry/report-balance';
import { TX, depFake } from './fakes';

describe('reportBalance', () => {
  it('records a new anchor on today\'s date', async () => {
    const { dep, lines } = depFake();
    await reportBalance(dep, TX, { idempotencyKey: 'k', type: 'balances', accountId: 'c1', debtId: null, amount: cents(-15000) });
    expect(lines[0]).toMatchObject({ type: 'balances', accountId: 'c1', date: '2027-01-05', amount: -15000 });
  });
});
