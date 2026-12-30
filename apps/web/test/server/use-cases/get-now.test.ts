import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@dape/core';
import { getMoney } from '@/server/use-cases/get-money';
import { getNow } from '@/server/use-cases/get-now';
import { getOutlook } from '@/server/use-cases/get-outlook';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { creditCard, c, d, tx } from '../../../../../packages/core/test/projection/helpers';
import { TODAY, aboveCeilingSnapshot, nowSnapshot, reais, shortMonthSnapshot } from '../../fixtures/now-snapshot';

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
      statements: [{ cardId: 'card', cardName: 'Cartão principal', closesAt: '2027-01-25', dueAt: '2027-02-05', paidWith: { type: 'fixed', day: 5 } }],
      closedStatements: [],
      ceiling: reais(4203),
      ceilingParts: { income: reais(8488), previousBalance: reais(815), otherOutflows: reais(5100) },
      estimatedInCeiling: { previousBalance: 0, otherOutflows: 0 },
      dueThisMonth: false,
      current: reais(3880),
      left: reais(323),
      daysToClose: 12,
      perDay: 2691,
      parts: { spending: reais(2512), installments: reais(1128), thirdParties: reais(240), people: ['Irmão'] },
      pace: { perDay: reais(110.25), monthEnd: reais(-889.75) },
      cardsWithoutPace: [],
      dueDateShortfall: 0,
      monthShortfall: null,
    });
  });

  it('on the closing day the statement is already the closed one, and the next one is open', () => {
    const now = getNow({ ...nowSnapshot, bills: [] }, d('2027-01-25'));
    expect(now.highlight).toMatchObject({ statements: [{ closesAt: '2027-02-25' }], daysToClose: 31 });
    expect(now.nextDue).toMatchObject({ kind: 'statement', amount: reais(3880), due: '2027-02-05' });
  });

  it('above the ceiling, `left` is what passed and nothing fits per day', () => {
    expect(statementOf(aboveCeilingSnapshot)).toMatchObject({ current: reais(4610), left: reais(-407), perDay: 0 });
  });

  it('gives the pace also when the month still ends well, and none without history', () => {
    const rich: Snapshot = { ...nowSnapshot, reportedBalances: nowSnapshot.reportedBalances.map((b) => ({ ...b, amount: reais(9000) })) };
    expect(statementOf(rich).pace).toMatchObject({ perDay: reais(110.25) });
    expect(statementOf(rich).pace?.monthEnd).toBeGreaterThan(0);
    const fresh: Snapshot = { ...nowSnapshot, transactions: nowSnapshot.transactions.filter((t) => t.source !== 'pdf') };
    expect(statementOf(fresh)).toMatchObject({ pace: null, cardsWithoutPace: ['Cartão principal'] });
  });

  it('says when a month before the one of the statement ends below zero, even within the ceiling', () => {
    const h = statementOf(shortMonthSnapshot);
    expect(h.left).toBeGreaterThan(0);
    expect(h.monthShortfall).toEqual({ referenceMonth: '2027-01', endBalance: reais(-85), estimate: 0 });
  });
  it('still says it on the closing day, when the statement shown is already the next one', () => {
    const h = statementOf(aboveCeilingSnapshot, d('2027-01-25'));
    expect(h.referenceMonth).toBe('2027-03');
    expect(h.monthShortfall).toMatchObject({ referenceMonth: '2027-02', endBalance: reais(-407) });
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

  it('with a history of Pix, says how much of the ceiling is an estimate, before and in the month', () => {
    const pix = ['2026-09-10', '2026-10-10', '2026-11-10', '2026-12-10'].map((date) => tx(`pix-${date}`, { accountId: 'cc', date: d(date), amount: reais(310) }));
    const { ceiling, estimatedInCeiling } = statementOf({ ...nowSnapshot, transactions: [...nowSnapshot.transactions, ...pix] });
    expect(estimatedInCeiling.previousBalance).toBeGreaterThan(0);
    expect(estimatedInCeiling.otherOutflows).toBe(reais(310));
    expect(ceiling + estimatedInCeiling.previousBalance + estimatedInCeiling.otherOutflows).toBe(reais(4203));
  });

  it('a card that closes and is due in the current month, beside one already paid, shows only what it has', () => {
    const s: Snapshot = {
      ...nowSnapshot, bills: [], installments: [],
      cards: [creditCard('open', { name: 'Nubank', closingDay: 20, dueDay: 28 }), creditCard('paid', { name: 'Inter', closingDay: 2, dueDay: 12 })],
      reportedBalances: [{ accountId: 'cc', debtId: null, date: d('2027-01-10'), amount: reais(3000) }, { accountId: 'reserve', debtId: null, date: d('2027-01-10'), amount: reais(0) }],
      statements: [{ id: 'inter', cardId: 'paid', referenceMonth: c('2027-01'), closesAt: d('2027-01-02'), dueAt: d('2027-01-12'), reportedTotal: null }],
      transactions: [
        tx('a', { cardId: 'open', date: d('2027-01-11'), amount: reais(500) }), tx('b', { cardId: 'paid', date: d('2026-12-20'), amount: reais(1000) }),
        tx('c', { type: 'statement_payment', accountId: 'cc', statementId: 'inter', date: d('2027-01-12'), amount: reais(1000) }),
      ],
    };
    expect(statementOf(s)).toMatchObject({ dueThisMonth: true, current: reais(500), ceiling: reais(2000), parts: { spending: reais(500) }, closedStatements: [], statements: [{ cardName: 'Nubank' }] });
    expect(getNow(s, TODAY).balance).toBe(reais(2000));
  });

  it('a closed statement to be paid is the next due when it comes before the bills', () => {
    const s: Snapshot = { ...nowSnapshot, transactions: nowSnapshot.transactions.filter((t) => t.id !== 'paid-cycle-jan'), bills: [], reportedBalances: [{ accountId: 'cc', debtId: null, date: d('2027-01-02'), amount: reais(9000) }] };
    expect(getNow(s, d('2027-01-03')).nextDue).toEqual({ kind: 'statement', description: 'Fatura Cartão principal', amount: reais(4435.5), due: '2027-01-05', daysLeft: 2 });
  });

  it('a statement of a month that is over, not paid, is the next due and part of what leaves now', () => {
    const s: Snapshot = {
      ...nowSnapshot, transactions: nowSnapshot.transactions.filter((t) => t.id !== 'paid-cycle-dec'),
      reportedBalances: [{ accountId: 'cc', debtId: null, date: d('2026-12-01'), amount: reais(1) }, ...nowSnapshot.reportedBalances],
    };
    expect(getNow(s, TODAY).nextDue).toMatchObject({ kind: 'statement', amount: reais(3417.75), due: '2026-12-07', daysLeft: -37 });
    const [late, paid] = [statementOf(s), statementOf(nowSnapshot)];
    expect(late.left).toBe(paid.left - reais(3417.75));
  });

  it('says what is missing, with what is already known', () => {
    const { highlight } = getNow({ ...nowSnapshot, cards: [], transactions: [], installments: [], statements: [] }, TODAY);
    expect(highlight).toEqual({
      type: 'missing',
      missing: ['card'],
      known: { income: { amount: reais(8488), day: 5 }, bills: reais(5100), balance: reais(1245) },
      usesCard: true,
      monthEnd: { referenceMonth: '2027-01', endBalance: reais(1245 - 5100), estimate: reais(0) },
    });
  });

  it('with more than the card missing, there is no month end to show', () => {
    const { highlight } = getNow({ ...nowSnapshot, cards: [], incomes: [], transactions: [], installments: [], statements: [], reportedBalances: [] }, TODAY);
    expect(highlight).toMatchObject({ missing: ['card', 'income', 'balance'], known: { income: null, balance: null }, monthEnd: null });
  });

  it('who does not use a card gets how the month ends, with its estimate apart', () => {
    const none = { ...nowSnapshot, cards: [], transactions: [], installments: [], statements: [] };
    expect(getNow(none, TODAY, { noCard: true }).highlight).toEqual({ type: 'month_end', referenceMonth: '2027-01', endBalance: reais(1245 - 5100), estimate: reais(0), withoutIncome: false });
    const pix = ['2026-09-10', '2026-10-10', '2026-11-10', '2026-12-10'].map((date) => tx(`pix-${date}`, { accountId: 'cc', date: d(date), amount: reais(310) }));
    const { highlight } = getNow({ ...none, transactions: pix }, TODAY, { noCard: true });
    if (highlight.type !== 'month_end') throw new Error(highlight.type);
    expect(highlight.estimate).toBeGreaterThan(0);
    expect(highlight.endBalance + highlight.estimate).toBe(reais(1245 - 5100));
  });
  it('without a card nor an income the month still has an end; without a balance it does not', () => {
    const none = { ...nowSnapshot, cards: [], incomes: [], transactions: [], installments: [], statements: [] };
    expect(getNow(none, TODAY, { noCard: true }).highlight).toMatchObject({ type: 'month_end', withoutIncome: true });
    expect(getNow({ ...none, reportedBalances: [] }, TODAY, { noCard: true }).highlight).toMatchObject({ type: 'missing', missing: ['balance'], usesCard: false, monthEnd: null });
  });
  it('without a card, a debt without its rate is still asked about', () => {
    const debt = { id: 'x', description: 'Empréstimo', rate: null, plannedPayment: reais(100), priority: 1, dueDay: null, paidOffAt: null } as unknown as Snapshot['debts'][number];
    const s: Snapshot = { ...nowSnapshot, cards: [], transactions: [], installments: [], statements: [], debts: [debt], reportedBalances: [...nowSnapshot.reportedBalances, { accountId: null, debtId: 'x', date: TODAY, amount: reais(900) }] };
    expect(getNow(s, TODAY, { noCard: true }).highlight).toEqual({ type: 'incomplete', questions: ['Qual é a taxa de juros de Empréstimo?'] });
  });
  it('the month ends the same in Agora, Seu dinheiro and Projeção', () => {
    const none = { ...nowSnapshot, cards: [], transactions: [], installments: [], statements: [] };
    const { highlight } = getNow(none, TODAY, { noCard: true });
    if (highlight.type !== 'month_end') throw new Error(highlight.type);
    expect(getMoney(none, TODAY).monthEnd?.balance).toBe(highlight.endBalance);
    const outlook = getOutlook(none, TODAY);
    expect(outlook.type === 'complete' && outlook.steps[0]?.endBalance).toBe(highlight.endBalance);
  });
  it('a card added later counts more than the old choice', () => {
    expect(getNow(nowSnapshot, TODAY, { noCard: true }).highlight.type).toBe('statement');
  });

  it('incomplete data becomes the questions to answer', () => {
    const debt = { id: 'x', description: 'Empréstimo', rate: null, plannedPayment: reais(100), priority: 1, dueDay: null, paidOffAt: null } as unknown as Snapshot['debts'][number];
    const s: Snapshot = { ...nowSnapshot, debts: [debt], reportedBalances: [...nowSnapshot.reportedBalances, { accountId: null, debtId: 'x', date: TODAY, amount: reais(900) }] };
    expect(getNow(s, TODAY).highlight).toEqual({ type: 'incomplete', questions: ['Qual é a taxa de juros de Empréstimo?'] });
  });
});
