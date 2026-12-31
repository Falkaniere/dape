import { describe, expect, it } from 'vitest';
import { cents, referenceMonth, civilDate } from '../../src/types/brands';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import { billOccurrence } from '../../src/occurrences/bills';
import type { Bill } from '../../src/occurrences/bills';

const c = referenceMonth;
const holidays = nationalBankHolidays(2027);

const ipva: Bill = {
  id: 'ipva', description: 'IPVA', amount: cents(60000), recurrence: 'yearly', dueDay: 20, dueMonth: 3,
  start: civilDate('2026-01-01'), end: null,
};
const rent: Bill = {
  id: 'aluguel', description: 'Aluguel', amount: cents(140000), recurrence: 'monthly', dueDay: 5, dueMonth: null,
  start: civilDate('2027-01-01'), end: civilDate('2027-06-30'),
};

describe('billOccurrence', () => {
  it('yearly IPVA occurs only in March, and 20/03/2027 (Saturday) falls due on Monday 22/03', () => {
    expect(billOccurrence(ipva, c('2027-03'), [], holidays)).toEqual({ due: '2027-03-22', amount: 60000, paid: false });
    expect(billOccurrence(ipva, c('2027-02'), [], holidays)).toBeNull();
    expect(billOccurrence(ipva, c('2027-04'), [], holidays)).toBeNull();
  });
  it('mensal respeita o fim', () => {
    expect(billOccurrence(rent, c('2027-06'), [], holidays)).not.toBeNull();
    expect(billOccurrence(rent, c('2027-07'), [], holidays)).toBeNull();
  });
  it('monthly respects the start', () => {
    expect(billOccurrence(rent, c('2026-12'), [], holidays)).toBeNull();
    expect(billOccurrence(rent, c('2027-01'), [], holidays)).not.toBeNull();
  });
  it('a bill registered after its due day still occurs in that month', () => {
    const late: Bill = { ...rent, start: civilDate('2027-01-20') };
    expect(billOccurrence(late, c('2027-01'), [], holidays)?.due).toBe('2027-01-05');
    expect(billOccurrence(late, c('2026-12'), [], holidays)).toBeNull();
  });
  it('an occurrence with a recorded payment comes back paid', () => {
    const r = billOccurrence(ipva, c('2027-03'), [{ billId: 'ipva', referenceMonth: c('2027-03') }], holidays);
    expect(r?.paid).toBe(true);
  });
  it('a payment of another reference month or another bill does not count', () => {
    const payments = [
      { billId: 'aluguel', referenceMonth: c('2027-03') },
      { billId: 'ipva', referenceMonth: c('2026-03') },
    ];
    expect(billOccurrence(ipva, c('2027-03'), payments, holidays)?.paid).toBe(false);
  });
  it('once occurs only in the start month', () => {
    const single: Bill = { ...rent, id: 'u', recurrence: 'once', start: civilDate('2027-04-01'), end: null, dueDay: 15 };
    expect(billOccurrence(single, c('2027-04'), [], holidays)?.due).toBe('2027-04-15');
    expect(billOccurrence(single, c('2027-05'), [], holidays)).toBeNull();
  });
  it('uses the amount and the day in force in each month', () => {
    const raised: Bill = { ...rent, changes: [{ from: c('2027-03'), amount: cents(150000), dueDay: 10 }] };
    expect(billOccurrence(raised, c('2027-02'), [], holidays)).toEqual({ due: '2027-02-05', amount: 140000, paid: false });
    expect(billOccurrence(raised, c('2027-03'), [], holidays)).toEqual({ due: '2027-03-10', amount: 150000, paid: false });
  });
  it('day 31 in a short month becomes the last day', () => {
    const end: Bill = { ...rent, id: 'x', dueDay: 31, end: null };
    expect(billOccurrence(end, c('2027-02'), [], holidays)?.due).toBe('2027-03-01');
  });
});
