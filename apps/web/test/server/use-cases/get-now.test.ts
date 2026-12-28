import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@dape/core';
import { getNow } from '@/server/use-cases/get-now';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { creditCard, c, d, tx } from '../../../../../packages/core/test/projection/helpers';
import { TODAY, aboveCeilingSnapshot, nowSnapshot, reais } from '../../fixtures/now-snapshot';

const statementOf = (s: Snapshot, today = TODAY): StatementHighlight => {
  const { highlight } = getNow(s, today);
  if (highlight.type !== 'statement') throw new Error(highlight.type);
  return highlight;
};

describe('getNow', () => {
  it('gives the numbers of the approved screen', () => {
    const now = getNow(nowSnapshot, TODAY);
    expect(now.balance).toBe(reais(1245));
    expect(now.nextDue).toEqual({ kind: 'bill', description: 'Luz', amount: reais(245), due: '2027-01-15', daysLeft: 2 });
    expect(now.highlight).toEqual({
      type: 'statement',
      referenceMonth: '2027-02',
      statements: [{ cardName: 'Cartão principal', closesAt: '2027-01-25', dueAt: '2027-02-05', paidWith: { type: 'fixed', day: 5 } }],
      closedStatements: [],
      ceiling: reais(4203),
      ceilingParts: { income: reais(8488), previousBalance: reais(815), otherOutflows: reais(5100), accountEstimate: 0 },
      current: reais(3880),
      left: reais(323),
      daysToClose: 12,
      perDay: 2691,
      parts: { spending: reais(2512), installments: reais(1128), thirdParties: reais(240), people: ['Irmão'] },
      pace: { cycles: 3, excess: reais(1000), monthEnd: reais(-1000) },
      cardsWithoutPace: [],
      dueDateShortfall: 0,
    });
  });

  it('above the ceiling, `left` is what passed and nothing fits per day', () => {
    expect(statementOf(aboveCeilingSnapshot)).toMatchObject({ current: reais(4610), left: reais(-407), perDay: 0 });
  });

  it('has no pace warning when the month still ends well, or without history', () => {
    const rich: Snapshot = { ...nowSnapshot, reportedBalances: nowSnapshot.reportedBalances.map((b) => ({ ...b, amount: reais(9000) })) };
    expect(statementOf(rich).pace).toBeNull();
    const fresh: Snapshot = { ...nowSnapshot, transactions: nowSnapshot.transactions.filter((t) => t.source !== 'pdf') };
    expect(statementOf(fresh)).toMatchObject({ pace: null, cardsWithoutPace: ['Cartão principal'] });
  });

  it('sums the cards due in the same month and names the statement already closed', () => {
    const s: Snapshot = {
      ...nowSnapshot,
      cards: [creditCard(), creditCard('second', { name: 'Nubank', closingDay: 10, dueDay: 3 })],
      statements: [...nowSnapshot.statements, { id: 'nu-feb', cardId: 'second', referenceMonth: c('2027-02'), closesAt: d('2027-01-10'), dueAt: d('2027-02-03'), reportedTotal: null }],
      transactions: [...nowSnapshot.transactions, tx('shoes', { cardId: 'second', date: d('2027-01-09'), amount: reais(100) })],
    };
    expect(statementOf(s)).toMatchObject({
      current: reais(3980),
      statements: [{ cardName: 'Cartão principal' }],
      closedStatements: [{ cardName: 'Nubank', amount: reais(100), dueAt: '2027-02-03' }],
    });
  });

  it('a closed statement to be paid is the next due when it comes before the bills', () => {
    const s: Snapshot = { ...nowSnapshot, transactions: nowSnapshot.transactions.filter((t) => t.id !== 'paid-cycle-jan'), bills: [] };
    expect(getNow(s, d('2027-01-03')).nextDue).toEqual({ kind: 'statement', description: 'Fatura Cartão principal', amount: reais(4435.5), due: '2027-01-05', daysLeft: 2 });
  });

  it('says what is missing, with what is already known', () => {
    const { highlight } = getNow({ ...nowSnapshot, cards: [], transactions: [], installments: [], statements: [] }, TODAY);
    expect(highlight).toEqual({
      type: 'missing',
      missing: ['card'],
      known: { income: { amount: reais(8488), day: 5 }, bills: reais(5100), balance: reais(1245) },
      monthEnd: { referenceMonth: '2027-01', endBalance: reais(1245 - 5100) },
    });
  });

  it('with more than the card missing, there is no month end to show', () => {
    const { highlight } = getNow({ ...nowSnapshot, cards: [], incomes: [], transactions: [], installments: [], statements: [], reportedBalances: [] }, TODAY);
    expect(highlight).toMatchObject({ missing: ['card', 'income', 'balance'], known: { income: null, balance: null }, monthEnd: null });
  });

  it('incomplete data becomes the questions to answer', () => {
    const debt = { id: 'x', description: 'Empréstimo', rate: null, plannedPayment: reais(100), priority: 1, dueDay: null, paidOffAt: null } as unknown as Snapshot['debts'][number];
    const s: Snapshot = { ...nowSnapshot, debts: [debt], reportedBalances: [...nowSnapshot.reportedBalances, { accountId: null, debtId: 'x', date: TODAY, amount: reais(900) }] };
    expect(getNow(s, TODAY).highlight).toEqual({ type: 'incomplete', questions: ['Qual é a taxa de juros de Empréstimo?'] });
  });
});
