import { describe, expect, it } from 'vitest';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import { statementBreakdown } from '../../src/statement/statement-breakdown';
import { openSpending } from '../../src/statement/open-spending';
import type { Snapshot } from '../../src/projection/snapshot';
import { TODAY, briefSnapshot, reais } from '../reference/brief-snapshot';
import { c, creditCard, d, snapshotEmpty, tx } from '../projection/helpers';

const of = (s: Snapshot) => openSpending(s, TODAY, nationalBankHolidays);

describe('openSpending', () => {
  it('has every line of the open statement of the brief, and only of it', () => {
    const { statements, lines, advance } = of(briefSnapshot);
    expect(statements).toMatchObject([{ cardId: 'card', referenceMonth: '2027-02', closesAt: '2027-01-25' }]);
    expect(statementBreakdown(lines)).toMatchObject({ spending: reais(2512), installments: reais(1128), thirdPartyTotal: reais(240), total: reais(3880) });
    expect(advance).toBe(0);
  });
  it('joins the open statements of every active card, each with its own month, and leaves the archived ones out', () => {
    const s: Snapshot = {
      ...snapshotEmpty(),
      cards: [creditCard('a'), creditCard('b', { closingDay: 10, dueDay: 20 }), creditCard('old', { archived: true })],
      transactions: [
        tx('on-a', { cardId: 'a', date: d('2027-01-12') }), tx('on-b', { cardId: 'b', date: d('2027-01-12') }),
        tx('closed-b', { cardId: 'b', date: d('2027-01-09') }), tx('on-old', { cardId: 'old', date: d('2027-01-12') }),
      ],
    };
    expect(of(s).lines.map((l) => [l.transactionId, l.referenceMonth])).toEqual([['on-a', '2027-02'], ['on-b', '2027-02']]);
  });
  it('says what was already paid in advance, never more than the statement has', () => {
    const paid = (amount: number): Snapshot => ({
      ...briefSnapshot,
      statements: [...briefSnapshot.statements, { id: 'feb', cardId: 'card', referenceMonth: c('2027-02'), closesAt: d('2027-01-25'), dueAt: d('2027-02-05'), reportedTotal: null }],
      transactions: [...briefSnapshot.transactions, tx('advance', { type: 'statement_payment', accountId: 'cc', statementId: 'feb', date: d('2027-01-12'), amount: reais(amount) })],
    });
    expect(of(paid(500)).advance).toBe(reais(500));
    expect(of(paid(9000)).advance).toBe(reais(3880));
  });
  it('without a card there is nothing', () => {
    expect(of(snapshotEmpty())).toEqual({ statements: [], lines: [], advance: 0 });
  });
});
