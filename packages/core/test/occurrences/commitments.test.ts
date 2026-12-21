import { describe, expect, it } from 'vitest';
import { cents, period, dateCivil } from '../../src/types/brands';
import { holidaysBankingNational } from '../../src/calendar/holidays';
import { occurrenceCommitment } from '../../src/occurrences/commitments';
import type { Commitment } from '../../src/occurrences/commitments';

const c = period;
const holidays = holidaysBankingNational(2027);

const ipva: Commitment = {
  id: 'ipva', description: 'IPVA', value: cents(60000), recurrence: 'yearly', dayDueDate: 20, monthDueDate: 3,
  start: dateCivil('2026-01-01'), end: null,
};
const rent: Commitment = {
  id: 'rent', description: 'Aluguel', value: cents(140000), recurrence: 'monthly', dayDueDate: 5, monthDueDate: null,
  start: dateCivil('2027-01-01'), end: dateCivil('2027-06-30'),
};

describe('occurrenceCommitment', () => {
  it('an annual IPVA occurs only in March, and 2027-03-20 (Saturday) is due on Monday 2027-03-22', () => {
    expect(occurrenceCommitment(ipva, c('2027-03'), [], holidays)).toEqual({ due: '2027-03-22', value: 60000, paid: false });
    expect(occurrenceCommitment(ipva, c('2027-02'), [], holidays)).toBeNull();
    expect(occurrenceCommitment(ipva, c('2027-04'), [], holidays)).toBeNull();
  });
  it('mensal respeita o fim', () => {
    expect(occurrenceCommitment(rent, c('2027-06'), [], holidays)).not.toBeNull();
    expect(occurrenceCommitment(rent, c('2027-07'), [], holidays)).toBeNull();
  });
  it('monthly respects the start', () => {
    expect(occurrenceCommitment(rent, c('2026-12'), [], holidays)).toBeNull();
    expect(occurrenceCommitment(rent, c('2027-01'), [], holidays)).not.toBeNull();
  });
  it('an occurrence with a recorded payment comes paid', () => {
    const r = occurrenceCommitment(ipva, c('2027-03'), [{ commitmentId: 'ipva', period: c('2027-03') }], holidays);
    expect(r?.paid).toBe(true);
  });
  it('a payment of another period or another commitment does not count', () => {
    const paid = [
      { commitmentId: 'rent', period: c('2027-03') },
      { commitmentId: 'ipva', period: c('2026-03') },
    ];
    expect(occurrenceCommitment(ipva, c('2027-03'), paid, holidays)?.paid).toBe(false);
  });
  it('one-off occurs only in the start month', () => {
    const unique: Commitment = { ...rent, id: 'u', recurrence: 'unique', start: dateCivil('2027-04-01'), end: null, dayDueDate: 15 };
    expect(occurrenceCommitment(unique, c('2027-04'), [], holidays)?.due).toBe('2027-04-15');
    expect(occurrenceCommitment(unique, c('2027-05'), [], holidays)).toBeNull();
  });
  it('day 31 in a short month becomes the last day', () => {
    const end: Commitment = { ...rent, id: 'x', dayDueDate: 31, end: null };
    expect(occurrenceCommitment(end, c('2027-02'), [], holidays)?.due).toBe('2027-03-01');
  });
});
