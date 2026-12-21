import { describe, expect, it } from 'vitest';
import { latestBalancePerDay } from '@/server/adapters/db/latest-balance-per-day';

const row = (id: string, accountId: string | null, debtId: string | null, date: string) => ({ id, accountId, debtId, date });

describe('latestBalancePerDay', () => {
  it('a second balance on the same day replaces the first', () => {
    expect(latestBalancePerDay([row('1', 'a', null, '2027-01-05'), row('2', 'a', null, '2027-01-05')]).map((r) => r.id)).toEqual(['2']);
  });
  it('keeps other days, accounts and debts', () => {
    const rows = [row('1', 'a', null, '2027-01-04'), row('2', 'a', null, '2027-01-05'), row('3', 'b', null, '2027-01-05'), row('4', null, 'a', '2027-01-05')];
    expect(latestBalancePerDay(rows)).toHaveLength(4);
  });
});
