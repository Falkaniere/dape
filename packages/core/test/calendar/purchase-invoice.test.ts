import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { period, dateCivil } from '../../src/types/brands';
import { holidaysBankingNational } from '../../src/calendar/holidays';
import { daysEpoch, forDaysEpoch, addMonths } from '../../src/calendar/dates';
import { invoiceDatesDefault, purchaseInvoice } from '../../src/calendar/purchase-invoice';

const d = dateCivil;
const c = period;
const holidays = (year: number) => holidaysBankingNational(year);
const card = { dayClosing: 3, dayDueDate: 10 };

describe('invoiceDatesDefault', () => {
  it('closing before due: same month', () => {
    expect(invoiceDatesDefault(c('2027-03'), card, holidays(2027))).toEqual({ closesAt: '2027-03-03', dueAt: '2027-03-10' });
  });
  it('closing after due: previous month', () => {
    expect(invoiceDatesDefault(c('2027-03'), { dayClosing: 30, dayDueDate: 7 }, holidays(2027))).toEqual({
      closesAt: '2027-02-28',
      dueAt: '2027-03-08',
    });
  });
  it('a due date on a Saturday goes to Monday (the closing is not adjusted)', () => {
    expect(invoiceDatesDefault(c('2027-04'), { dayClosing: 3, dayDueDate: 10 }, holidays(2027))).toEqual({
      closesAt: '2027-04-03',
      dueAt: '2027-04-12',
    });
  });
});

describe('faturaDaCompra (fecha dia 3, vence dia 10)', () => {
  const f = (date: string) => purchaseInvoice(d(date), card, [], holidays);
  it('02/20 falls on the March invoice', () => {
    expect(f('2027-02-20')).toEqual({
      period: '2027-03',
      closesAt: '2027-03-03',
      dueAt: '2027-03-10',
      invoiceId: null,
    });
  });
  it('a purchase on the closing day goes to the next one', () => expect(f('2027-03-03').period).toBe('2027-04'));
  it('a purchase on the day before closing stays', () => expect(f('2027-03-02').period).toBe('2027-03'));
  it('closes 30 / due 7: a purchase on 01/31 falls in March, with closing on 02/28', () => {
    const r = purchaseInvoice(d('2027-01-31'), { dayClosing: 30, dayDueDate: 7 }, [], holidays);
    expect(r.period).toBe('2027-03');
    expect(r.closesAt).toBe('2027-02-28');
  });
  it('uses the known invoice when the bank changed the closing date', () => {
    const known = { id: 'f-mar', period: c('2027-03'), closesAt: d('2027-03-05'), dueAt: d('2027-03-12') };
    const r = purchaseInvoice(d('2027-03-04'), card, [known], holidays);
    expect(r).toEqual({ period: '2027-03', closesAt: '2027-03-05', dueAt: '2027-03-12', invoiceId: 'f-mar' });
  });
  it('propriedade: fechaEm(anterior) <= compra < fechaEm(escolhida)', async () => {
    const start = forDaysEpoch(d('2026-01-01'));
    const end = forDaysEpoch(d('2029-12-31'));
    await fc.assert(
      fc.property(
        fc.integer({ min: start, max: end }),
        fc.integer({ min: 1, max: 31 }),
        fc.integer({ min: 1, max: 31 }),
        (n, dayClosing, dayDueDate) => {
          const cart = { dayClosing, dayDueDate };
          const purchase = daysEpoch(n);
          const r = purchaseInvoice(purchase, cart, [], holidays);
          const previous = invoiceDatesDefault(addMonths(r.period, -1), cart, holidays(2026));
          return previous.closesAt <= purchase && purchase < r.closesAt;
        },
      ),
      { numRuns: 1000 },
    );
  });
});
