import { describe, expect, it } from 'vitest';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import { statementDepartures } from '../../src/statement/statement-departures';
import { R, c, creditCard, d, snapshotEmpty, tx } from '../projection/helpers';

const statement = { id: 'f', cardId: 'card', referenceMonth: c('2027-02'), closesAt: d('2027-01-25'), dueAt: d('2027-02-06'), reportedTotal: null };
const pay = (id: string, date: string, amount: number) => tx(id, { type: 'statement_payment', statementId: 'f', accountId: 'cc', date: d(date), amount: R(amount) });

describe('statementDepartures', () => {
  it('an unpaid statement leaves on the due date, moved to a business day', () => {
    const departure = statementDepartures({ ...snapshotEmpty(), cards: [creditCard()], statements: [statement] }, nationalBankHolidays);
    expect(departure('card', c('2027-02'))).toEqual({ date: '2027-02-10', paid: null });
    expect(departure('card', c('2027-03'))).toEqual({ date: '2027-03-05', paid: null });
  });
  it('a paid one left on the date of the first payment, with what was paid', () => {
    const departure = statementDepartures({ ...snapshotEmpty(), cards: [creditCard()], statements: [statement], transactions: [pay('b', '2027-02-04', 30), pay('a', '2027-02-02', 70)] }, nationalBankHolidays);
    expect(departure('card', c('2027-02'))).toEqual({ date: '2027-02-02', paid: 100 });
  });
  it('is null for a card that is not in the snapshot', () => {
    expect(statementDepartures(snapshotEmpty(), nationalBankHolidays)('gone', c('2027-02'))).toBeNull();
  });
});
