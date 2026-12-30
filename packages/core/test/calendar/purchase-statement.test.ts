import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { referenceMonth, civilDate } from '../../src/types/brands';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import { fromEpochDays, toEpochDays, addMonths } from '../../src/calendar/dates';
import { hasClosed, statementDefaultDates, purchaseStatement } from '../../src/calendar/purchase-statement';

const d = civilDate;
const c = referenceMonth;
const holidays = (year: number) => nationalBankHolidays(year);
const card = { closingDay: 3, dueDay: 10 };

describe('statementDefaultDates', () => {
  it('closing before due date: same month', () => {
    expect(statementDefaultDates(c('2027-03'), card, holidays(2027))).toEqual({ closesAt: '2027-03-03', dueAt: '2027-03-10' });
  });
  it('closing after due date: previous month', () => {
    expect(statementDefaultDates(c('2027-03'), { closingDay: 30, dueDay: 7 }, holidays(2027))).toEqual({
      closesAt: '2027-02-28',
      dueAt: '2027-03-08',
    });
  });
  it('a Saturday due date goes to Monday (closing is not adjusted)', () => {
    expect(statementDefaultDates(c('2027-04'), { closingDay: 3, dueDay: 10 }, holidays(2027))).toEqual({
      closesAt: '2027-04-03',
      dueAt: '2027-04-12',
    });
  });
});

describe('hasClosed', () => {
  it('is closed from the closing day on', () => {
    expect([d('2027-03-02'), d('2027-03-03'), d('2027-03-04')].map((day) => hasClosed(d('2027-03-03'), day))).toEqual([false, true, true]);
  });
});

describe('faturaDaCompra (fecha dia 3, vence dia 10)', () => {
  const f = (date: string) => purchaseStatement(d(date), card, [], holidays);
  it('20/02 falls on the March statement', () => {
    expect(f('2027-02-20')).toEqual({
      referenceMonth: '2027-03',
      closesAt: '2027-03-03',
      dueAt: '2027-03-10',
      statementId: null,
    });
  });
  it('a purchase the day before the closing stays on the statement that is closing', () => expect(f('2027-03-02').referenceMonth).toBe('2027-03'));
  it('a purchase on the closing day goes to the next one', () => expect(f('2027-03-03').referenceMonth).toBe('2027-04'));
  it('and so does one the day after', () => expect(f('2027-03-04').referenceMonth).toBe('2027-04'));
  it('crosses the year: bought on 26/12, closes on 25/01 and is due in February', () => {
    const r = purchaseStatement(d('2026-12-26'), { closingDay: 25, dueDay: 5 }, [], holidays);
    expect(r).toMatchObject({ referenceMonth: '2027-02', closesAt: '2027-01-25', dueAt: '2027-02-05' });
  });
  it('closes 31: in February the last day of the month is the closing day', () => {
    const days = { closingDay: 31, dueDay: 10 };
    expect(purchaseStatement(d('2027-02-27'), days, [], holidays)).toMatchObject({ closesAt: '2027-02-28', referenceMonth: '2027-03' });
    expect(purchaseStatement(d('2027-02-28'), days, [], holidays)).toMatchObject({ closesAt: '2027-03-31', referenceMonth: '2027-04' });
  });
  it('a statement closed early sends that day and the following ones to the next one', () => {
    const early = { id: 'f-mar', referenceMonth: c('2027-03'), closesAt: d('2027-03-01'), dueAt: d('2027-03-10') };
    expect(purchaseStatement(d('2027-02-28'), card, [early], holidays).referenceMonth).toBe('2027-03');
    expect(purchaseStatement(d('2027-03-01'), card, [early], holidays).referenceMonth).toBe('2027-04');
  });
  it('closes 30 / due 7: a purchase on 31/01 falls in March, with closing on 28/02', () => {
    const r = purchaseStatement(d('2027-01-31'), { closingDay: 30, dueDay: 7 }, [], holidays);
    expect(r.referenceMonth).toBe('2027-03');
    expect(r.closesAt).toBe('2027-02-28');
  });
  it('uses the known statement when the bank changed the closing date', () => {
    const knownItem = { id: 'f-mar', referenceMonth: c('2027-03'), closesAt: d('2027-03-05'), dueAt: d('2027-03-12') };
    const r = purchaseStatement(d('2027-03-04'), card, [knownItem], holidays);
    expect(r).toEqual({ referenceMonth: '2027-03', closesAt: '2027-03-05', dueAt: '2027-03-12', statementId: 'f-mar' });
  });
  it('propriedade: fechaEm(anterior) <= compra < fechaEm(escolhida)', async () => {
    const start = toEpochDays(d('2026-01-01'));
    const end = toEpochDays(d('2029-12-31'));
    await fc.assert(
      fc.property(
        fc.integer({ min: start, max: end }),
        fc.integer({ min: 1, max: 31 }),
        fc.integer({ min: 1, max: 31 }),
        (n, closingDay, dueDay) => {
          const cart = { closingDay, dueDay };
          const purchase = fromEpochDays(n);
          const r = purchaseStatement(purchase, cart, [], holidays);
          const previous = statementDefaultDates(addMonths(r.referenceMonth, -1), cart, holidays(2026));
          return previous.closesAt <= purchase && purchase < r.closesAt;
        },
      ),
      { numRuns: 1000 },
    );
  });
});
