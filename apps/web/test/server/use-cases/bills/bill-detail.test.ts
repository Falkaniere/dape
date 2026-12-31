import { describe, expect, it } from 'vitest';
import { cents, civilDate, referenceMonth } from '@dape/core';
import type { Bill } from '@dape/core';
import { billDetail } from '@/server/use-cases/bills/bill-detail';

const TODAY = civilDate('2027-01-13');
const rent: Bill = { id: 'a', description: 'Aluguel', amount: cents(260000), recurrence: 'monthly', dueDay: 5, dueMonth: null, start: TODAY, end: null };
const text = (over: Partial<Bill>) => billDetail({ ...rent, ...over }, TODAY).replace(/\u00a0/g, ' ');

describe('billDetail', () => {
  it('says how much and when, for each recurrence', () => {
    expect(text({})).toBe('R$ 2.600,00 todo dia 5');
    expect(text({ recurrence: 'yearly', dueMonth: 3 })).toBe('R$ 2.600,00 todo ano, dia 5/3');
    expect(text({ recurrence: 'once' })).toBe('R$ 2.600,00 uma vez, dia 5');
  });
  it('shows what is in force now and the next change', () => {
    const changes = [{ from: referenceMonth('2027-03'), amount: cents(280000), dueDay: 8 }];
    expect(text({ changes })).toBe('R$ 2.600,00 todo dia 5. A partir de março de 2027: R$ 2.800,00 todo dia 8');
    expect(text({ changes: [{ ...changes[0]!, from: referenceMonth('2027-01') }] })).toBe('R$ 2.800,00 todo dia 8');
  });
});
