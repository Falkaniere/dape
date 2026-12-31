import { describe, expect, it } from 'vitest';
import { changeableMonths } from '../../src/occurrences/changeable-months';
import type { Bill } from '../../src/occurrences/bills';
import type { Snapshot } from '../../src/projection/snapshot';
import { cents, civilDate } from '../../src/types/brands';

const TODAY = civilDate('2027-01-13');
const bill = (over: Partial<Bill> = {}): Bill => ({
  id: 'b', description: 'Aluguel', amount: cents(1000), recurrence: 'monthly', dueDay: 5, dueMonth: null, start: civilDate('2026-06-01'), end: null, ...over,
});
const months = (b: Bill, ...paid: string[]) =>
  changeableMonths({ transactions: paid.map((referenceMonth) => ({ billId: 'b', referenceMonth })) } as unknown as Snapshot, b, TODAY);

describe('changeableMonths', () => {
  it('goes from the current month, also when already due, to the same one next year', () => {
    expect(months(bill())).toHaveLength(13);
    expect(months(bill())[0]).toBe('2027-01');
    expect(months(bill()).at(-1)).toBe('2028-01');
  });
  it('leaves out what is already paid', () => {
    expect(months(bill(), '2027-01', '2027-02')[0]).toBe('2027-03');
  });
  it('a yearly bill only in its month, and next year when this one is paid', () => {
    const iptu = bill({ recurrence: 'yearly', dueMonth: 1 });
    expect(months(iptu)).toEqual(['2027-01', '2028-01']);
    expect(months(iptu, '2027-01')).toEqual(['2028-01']);
  });
  it('a single one in its month; one that is over has none', () => {
    expect(months(bill({ recurrence: 'once', start: civilDate('2027-03-01') }))).toEqual(['2027-03']);
    expect(months(bill({ recurrence: 'once' }))).toEqual([]);
    expect(months(bill({ end: civilDate('2027-02-10') }))).toEqual(['2027-01', '2027-02']);
  });
});
