import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@dape/core';
import { getSpending } from '@/server/use-cases/spending/get-spending';
import { getNow } from '@/server/use-cases/get-now';
import { categoryCeilings } from '../../../../../../packages/core/test/reference/brief-snapshot';
import { c, creditCard, d, tx } from '../../../../../../packages/core/test/projection/helpers';
import { TODAY, nowSnapshot, reais } from '../../../fixtures/now-snapshot';

const ceilings = [...categoryCeilings].map(([category, amount]) => ({ category, amount }));
const of = (over: Partial<Snapshot> = {}, chosen: Parameters<typeof getSpending>[1] = ceilings) => getSpending({ ...nowSnapshot, ...over }, chosen, TODAY);
const withTx = (...more: Snapshot['transactions']) => ({ transactions: [...nowSnapshot.transactions, ...more] });
const debt = { id: 'debt', transactionId: 'brother', amount: reais(240), combinedDate: null, paidOffAt: null };

describe('getSpending', () => {
  it('says how much still fits in total, the same number as Agora', () => {
    expect(of().left).toBe(reais(323));
    expect(of({ cards: [], statements: [], installments: [], transactions: [] }).left).toBeNull();
  });
  it('gives the numbers of the approved screen, the categories over the ceiling first', () => {
    const view = of();
    expect(view.categories.map((x) => [x.label, x.spent, x.ceiling])).toEqual([
      ['Mercado', reais(1180), reais(1100)], ['Comer fora', reais(512), reais(450)], ['Outros', reais(340), reais(455)],
      ['Transporte', reais(290), reais(380)], ['Saúde', reais(190), reais(300)], ['Saída planejada do casal', 0, reais(150)],
    ]);
    expect(view.statements).toEqual([{ cardName: 'Cartão principal', closesAt: '2027-01-25' }]);
    expect(view.totals).toEqual({ spending: reais(2512), installments: reais(1128), thirdParties: reais(240), advance: 0, owed: reais(3880) });
  });
  it('the total is the same as in Agora', () => {
    const now = getNow(nowSnapshot, TODAY).highlight;
    expect(now).toMatchObject({ current: of().totals.owed });
  });
  it("someone else's purchase never enters a category, even with one recorded", () => {
    const view = of(withTx(tx('gift', { cardId: 'card', date: TODAY, amount: reais(5000), category: 'mercado', counterpart: 'Bia' })));
    expect(view.categories.find((x) => x.id === 'mercado')?.spent).toBe(reais(1180));
    expect(view.people.map((p) => [p.nickname, p.amount])).toEqual([['Bia', reais(5000)], ['Irmão', reais(240)]]);
  });
  it('unclassified spending has its own line, last, and a category without a ceiling only its spending', () => {
    const view = of(withTx(tx('?', { cardId: 'card', date: TODAY, amount: reais(9) }), tx('pet', { cardId: 'card', date: TODAY, amount: reais(7), category: 'Pet' })), [{ category: 'mercado', amount: null }]);
    expect(view.categories.at(-1)).toMatchObject({ id: null, label: 'Sem categoria', spent: reais(9), ceiling: null });
    expect(view.categories.find((x) => x.id === 'Pet')).toMatchObject({ label: 'Pet', ceiling: null, left: null });
    expect(view.categories.find((x) => x.id === 'mercado')).toMatchObject({ spent: reais(1180), ceiling: null });
  });
  it('a category without spending and without a ceiling is only an option to choose', () => {
    const view = of({}, [{ category: 'Viagem', amount: null }]);
    expect(view.categories.map((x) => x.id)).not.toContain('Viagem');
    expect(view.categoryOptions.map((o) => o.label)).toContain('Viagem');
  });
  it('lists the transactions from the newest, with the installments of this statement apart', () => {
    const { transactions } = of();
    expect(transactions.filter((t) => t.installment === null).map((t) => t.id)).toEqual(['others', 'health', 'transport', 'eating-out', 'brother', 'groceries']);
    expect(transactions.filter((t) => t.installment !== null).map((t) => [t.id, t.amount, t.installment])).toContainEqual(['Geladeira', reais(412), { number: 7, total: 10 }]);
  });
  it('a purchase can be corrected starting from what it has', () => {
    expect(of().transactions.find((t) => t.id === 'groceries')).toMatchObject({
      categoryLabel: 'Mercado', canClassify: true,
      correction: { type: 'expense', amountText: '1.180,00', description: 'groceries', dateText: '04/01/2027', paymentMethodId: 'card', category: 'mercado', linkId: null, nicknameCounterpart: null },
    });
    expect(of().transactions.find((t) => t.id === 'brother')).toMatchObject({ canClassify: false, correction: { nicknameCounterpart: 'Irmão' } });
  });
  it('without a correction: installments, a refund, a refunded purchase and one already paid back', () => {
    const view = of({
      ...withTx(tx('back', { type: 'reversal', reversedId: 'groceries', date: TODAY, amount: reais(80) }), tx('paid', { type: 'income', accountId: 'cc', receivableId: 'debt', date: TODAY, amount: reais(100) })),
      receivables: [debt],
    });
    const correctionOf = (id: string) => view.transactions.find((t) => t.id === id)?.correction;
    expect(['Geladeira', 'back', 'groceries', 'brother'].map(correctionOf)).toEqual([null, null, null, null]);
    expect(view.transactions.find((t) => t.id === 'back')).toMatchObject({ amount: reais(-80), isRefund: true });
    expect(view.categories.find((x) => x.id === 'mercado')?.spent).toBe(reais(1100));
  });
  it('what someone owes goes down with what they paid back, and the statement does not', () => {
    const paid = tx('paid', { type: 'income', accountId: 'cc', receivableId: 'debt', date: TODAY, amount: reais(100) });
    const [brother] = of({ ...withTx(paid), receivables: [debt] }).people;
    expect(brother).toEqual({
      nickname: 'Irmão', amount: reais(240), left: reais(140),
      debts: [{ receivableId: 'debt', description: 'brother', date: '2027-01-06', left: reais(140) }],
      payments: [{ id: 'paid', date: TODAY, amount: reais(100) }],
    });
    expect(of({ receivables: [{ ...debt, amount: null }] }).people[0]?.debts[0]?.left).toBe(reais(240));
  });
  it('spending outside the card is listed apart and does not enter the statement', () => {
    const view = of(withTx(tx('pix', { accountId: 'cc', date: TODAY, amount: reais(50), category: 'mercado' })));
    expect(view.basis).toBe('statement');
    expect(view.outsideCard).toMatchObject({ spending: reais(50), thirdParties: [], transactions: [{ id: 'pix', paymentMethodName: 'Conta Itaú', canClassify: true }] });
    expect(view.categories.find((x) => x.id === 'mercado')?.spent).toBe(reais(1180));
  });
  it("someone else's Pix is never in the sum outside the card, and they can pay it back", () => {
    const view = of({
      ...withTx(tx('mine', { accountId: 'cc', date: TODAY, amount: reais(50) }), tx('theirs', { accountId: 'cc', date: TODAY, amount: reais(300), counterpart: 'Bia' })),
      receivables: [{ ...debt, transactionId: 'theirs', amount: reais(300) }],
    });
    expect(view.outsideCard).toMatchObject({ spending: reais(50), thirdParties: [{ counterpart: 'Bia', amount: reais(300) }] });
    expect(view.people.find((p) => p.nickname === 'Bia')).toMatchObject({ amount: null, left: reais(300) });
    expect(view.totals.thirdParties).toBe(reais(240));
  });
  it('a refund lowers what they owe, down to nothing', () => {
    const refund = (amount: number) => of({ ...withTx(tx('back', { type: 'reversal', reversedId: 'brother', date: TODAY, amount: reais(amount) })), receivables: [debt] }).people[0];
    expect(refund(40)).toMatchObject({ amount: reais(200), left: reais(200) });
    expect(refund(240)).toMatchObject({ amount: reais(0), left: 0, debts: [] });
  });
  it('the debt stays after the statement closed, until it is paid', () => {
    const later = d('2027-01-26');
    const paid = (amount: number) => ({ ...nowSnapshot, ...withTx(tx('paid', { type: 'income', accountId: 'cc', receivableId: 'debt', date: later, amount: reais(amount) })), receivables: [debt] });
    expect(getSpending({ ...nowSnapshot, receivables: [debt] }, ceilings, later).people).toMatchObject([{ nickname: 'Irmão', amount: null, left: reais(240) }]);
    expect(getSpending(paid(100), ceilings, later).people).toMatchObject([{ amount: null, left: reais(140), payments: [{ id: 'paid' }] }]);
    expect(getSpending(paid(240), ceilings, later).people).toMatchObject([{ left: 0, payments: [{ id: 'paid' }] }]);
    expect(getSpending(paid(240), ceilings, d('2027-03-01')).people).toEqual([]);
  });
  it('one marked as paid off is not asked again', () => {
    expect(of({ receivables: [{ ...debt, paidOffAt: TODAY }] }).people[0]).toMatchObject({ left: 0, debts: [] });
  });
  it('to classify: also the old purchase whose refund is what shows here', () => {
    const view = of(withTx(tx('?', { cardId: 'card', date: TODAY, amount: reais(9) }), tx('old', { cardId: 'card', date: d('2026-12-01'), amount: reais(90) }), tx('back', { type: 'reversal', reversedId: 'old', date: TODAY, amount: reais(90) })));
    expect(view.toClassify.map((t) => [t.id, t.amount]).sort()).toEqual([['?', reais(9)], ['old', reais(90)]]);
  });
  it('says what holds a purchase that cannot leave', () => {
    const view = of({ ...withTx(tx('paid', { type: 'income', accountId: 'cc', receivableId: 'debt', date: TODAY, amount: reais(100) })), receivables: [debt] });
    expect(view.transactions.find((t) => t.id === 'brother')?.tied).toBe('payback');
    expect(view.transactions.find((t) => t.id === 'groceries')?.tied).toBeNull();
  });
  it('without a card, the month of the accounts is what there is to classify', () => {
    const view = of({ cards: [], installments: [], transactions: [tx('pix', { accountId: 'cc', date: TODAY, amount: reais(50), category: 'mercado' })] });
    expect(view).toMatchObject({ basis: 'month', month: c('2027-01'), statements: [], outsideCard: null, totals: { spending: reais(50), owed: reais(50) } });
    expect(view.transactions.map((t) => t.id)).toEqual(['pix']);
    expect(view.categories[0]).toMatchObject({ id: 'mercado', ceiling: reais(1100) });
  });
  it('two cards show both closings and one sum', () => {
    const view = of({ cards: [creditCard(), creditCard('b', { name: 'Inter', closingDay: 20, dueDay: 28 })], ...withTx(tx('b1', { cardId: 'b', date: d('2027-01-12'), amount: reais(20), category: 'mercado' })) });
    expect(view.statements.map((x) => x.cardName)).toEqual(['Inter', 'Cartão principal']);
    expect(view.categories.find((x) => x.id === 'mercado')?.spent).toBe(reais(1200));
  });
});
