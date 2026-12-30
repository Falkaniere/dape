import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../../src/projection/snapshot';
import { monthPayables } from '../../src/occurrences/month-payables';
import { R, c, checkingAccount, creditCard, d, installment, snapshotEmpty, tx } from '../projection/helpers';
import { TODAY, briefSnapshot, reais } from '../reference/brief-snapshot';

const today = d('2027-01-13');
const january = c('2027-01');
const base = (over: Partial<Snapshot>): Snapshot => ({ ...snapshotEmpty(), accounts: [checkingAccount()], cards: [creditCard()], ...over });
const bill = (id: string, dueDay: number, over = {}) => ({
  id, description: id, amount: R(10000), recurrence: 'monthly' as const, dueDay, dueMonth: null, start: d('2026-01-01'), end: null, ...over,
});
const statement = (over = {}) => ({ id: 'f', cardId: 'card', referenceMonth: january, closesAt: d('2027-01-03'), dueAt: d('2027-01-10'), reportedTotal: null, ...over });
const purchase = (date: string, over = {}) => tx('p', { cardId: 'card', date: d(date), amount: R(50000), ...over });

describe('monthPayables', () => {
  it('splits the example month into what is left and what was paid', () => {
    const r = monthPayables(briefSnapshot, TODAY, january);
    expect(r.unpaid.map((p) => [p.name, p.dueAt, p.amount])).toEqual([['Luz', '2027-01-15', reais(245)], ['Internet', '2027-01-20', reais(185)]]);
    expect(r.unpaidTotal).toBe(reais(430));
    expect(r.paid.filter((p) => p.kind === 'bill').map((p) => p.name)).toEqual(['Aluguel', 'Escola', 'Impostos']);
    expect(r.paid.find((p) => p.kind === 'statement')).toMatchObject({ transactionId: 'payment', amount: reais(5537) });
    expect(r.paidTotal).toBe(reais(4670 + 5537));
  });
  it('a bill stays in its reference month even when the business day falls in the next one', () => {
    // 31/01/2027 is a Sunday
    const r = monthPayables(base({ bills: [bill('Curso', 31)] }), today, january);
    expect(r.unpaid[0]).toMatchObject({ referenceMonth: '2027-01', dueAt: '2027-02-01', canPay: true });
  });
  it('a payment counts by the month it is for, not by its date', () => {
    const early = tx('pay', { accountId: 'cc', billId: 'Luz', referenceMonth: c('2027-02'), date: d('2027-01-12'), amount: R(9000) });
    const s = base({ bills: [bill('Luz', 15)], transactions: [early] });
    expect(monthPayables(s, today, january)).toMatchObject({ unpaidTotal: 10000, paid: [] });
    expect(monthPayables(s, today, c('2027-02'))).toMatchObject({ unpaid: [], paid: [{ transactionId: 'pay', amount: 9000, date: '2027-01-12' }] });
  });
  it('a paid bill that was removed or ended keeps its payment in sight', () => {
    const paid = tx('pay', { accountId: 'cc', billId: 'gone', referenceMonth: january, date: d('2027-01-02'), amount: R(9000), description: 'Academia' });
    expect(monthPayables(base({ transactions: [paid] }), today, january).paid).toMatchObject([{ name: 'Academia', amount: 9000 }]);
  });
  it('a closed statement can be paid; an open one is listed but cannot', () => {
    const closed = base({ statements: [statement()], transactions: [purchase('2027-01-02')], installments: [installment('p', 1, 1, R(50000), january)] });
    expect(monthPayables(closed, today, january).unpaid).toMatchObject([{ kind: 'statement', id: 'f', name: 'Cartão principal', accountId: 'cc', canPay: true, openUntil: null }]);
    const open = base({ ...closed, statements: [statement({ closesAt: d('2027-01-14'), dueAt: d('2027-01-20') })] });
    expect(monthPayables(open, today, january).unpaid).toMatchObject([{ canPay: false, openUntil: '2027-01-13' }]);
  });
  it('on the closing day the statement is already closed', () => {
    const s = base({ statements: [statement({ closesAt: today, dueAt: d('2027-01-20') })], transactions: [purchase('2027-01-02')], installments: [installment('p', 1, 1, R(50000), january)] });
    expect(monthPayables(s, today, january).unpaid).toMatchObject([{ canPay: true, openUntil: null }]);
  });
  it('booklet installments are listed only while they have not left, without a payment to record', () => {
    const plan = tx('loan', { accountId: 'cc', date: d('2027-01-05'), nInstallments: 3, amount: R(30000), description: 'Empréstimo' });
    const rows = [5, 5, 5].map((_, i) => ({ ...installment('loan', i + 1, 3, R(10000), c(`2027-0${i + 1}`)), dueAt: d(`2027-0${i + 1}-05`) }));
    const s = base({ transactions: [plan], installments: rows });
    expect(monthPayables(s, today, january).unpaid).toEqual([]);
    expect(monthPayables(s, today, c('2027-02')).unpaid).toMatchObject([{ kind: 'installment', name: 'Empréstimo', dueAt: '2027-02-05', canPay: false }]);
  });
  it('a single payment already dated ahead is listed too', () => {
    const s = base({ transactions: [tx('last', { accountId: 'cc', date: d('2027-01-20'), amount: R(7000) }), tx('past', { accountId: 'cc', date: d('2027-01-10'), amount: R(1) })] });
    expect(monthPayables(s, today, january).unpaid).toMatchObject([{ kind: 'installment', id: 'last', amount: 7000 }]);
  });
  describe('debts', () => {
    const debt = { id: 'loan', description: 'Cheque especial', rate: R(80000) as never, plannedPayment: R(30000), dueDay: 31, priority: 1, paidOffAt: null };
    const debtSnapshot = (balance: number, over: Partial<Snapshot> = {}) => base({
      debts: [debt], reportedBalances: [{ accountId: null, debtId: 'loan', date: d('2027-01-01'), amount: R(balance) }], ...over,
    });
    const payment = tx('dp', { type: 'debt_payment', accountId: 'cc', debtId: 'loan', date: d('2027-01-10'), amount: R(10000) });

    it('the planned payment is due on its day, minus what was already paid this month', () => {
      expect(monthPayables(debtSnapshot(500000), today, january).unpaid).toMatchObject([{ kind: 'debt', amount: 30000, dueAt: '2027-01-31', canPay: true }]);
      const partly = monthPayables(debtSnapshot(500000, { transactions: [payment] }), today, january);
      expect(partly.unpaid).toMatchObject([{ amount: 20000 }]);
      expect(partly.paid).toMatchObject([{ kind: 'debt', transactionId: 'dp', name: 'Cheque especial', amount: 10000 }]);
    });
    it('never asks for more than the debt with the interest of the month', () => {
      expect(monthPayables(debtSnapshot(10000), today, january).unpaid).toMatchObject([{ amount: 10800 }]);
    });
    it('next month counts on this month being paid, and cannot be recorded ahead', () => {
      expect(monthPayables(debtSnapshot(10000), today, c('2027-02')).unpaid).toEqual([]);
      // 400 → 432−300 = 132 → 142,56
      expect(monthPayables(debtSnapshot(40000), today, c('2027-02')).unpaid).toMatchObject([{ amount: 14256, canPay: false }]);
    });
    it('a debt without a day goes last, and one paid off or without a plan is not listed', () => {
      const s = debtSnapshot(500000, { bills: [bill('Luz', 28)] });
      s.debts = [{ ...debt, dueDay: null }];
      expect(monthPayables(s, today, january).unpaid.map((p) => p.dueAt)).toEqual(['2027-01-28', null]);
      s.debts = [{ ...debt, plannedPayment: null }, { ...debt, id: 'x', paidOffAt: d('2027-01-02') }];
      expect(monthPayables(s, today, january).unpaid.map((p) => p.kind)).toEqual(['bill']);
    });
  });
  it('a bill paid with a card is in its statement, not in the total paid', () => {
    const onCard = tx('pay', { cardId: 'card', billId: 'Luz', referenceMonth: january, date: d('2027-01-02'), amount: R(10000) });
    expect(monthPayables(base({ bills: [bill('Luz', 15)], transactions: [onCard] }), today, january)).toMatchObject({ paid: [{ onCard: true }], paidTotal: 0 });
  });
  it('a paid statement stays in the month it was due, moved to a business day', () => {
    // 31/01/2027 is a Sunday: it leaves on 01/02
    const s = base({
      statements: [statement({ dueAt: d('2027-01-31') })], installments: [installment('p', 1, 1, R(50000), january)],
      transactions: [purchase('2027-01-02'), tx('pay', { type: 'statement_payment', accountId: 'cc', statementId: 'f', date: d('2027-01-12'), amount: R(50000) })],
    });
    expect(monthPayables(s, today, january).paid).toEqual([]);
    expect(monthPayables(s, today, c('2027-02')).paid).toHaveLength(1);
  });
  it('says how much of a statement belongs to other people, and leaves out what the reserve pays', () => {
    const s = base({
      accounts: [checkingAccount(), checkingAccount('reserve', { inCash: false })], statements: [statement()],
      installments: [installment('p', 1, 1, R(50000), january), installment('q', 1, 1, R(24000), january)],
      transactions: [
        purchase('2027-01-02'), { ...purchase('2027-01-02', { counterpart: 'Irmão', amount: R(24000) }), id: 'q' }, tx('ahead', { accountId: 'reserve', date: d('2027-01-20') }),
        tx('lent', { accountId: 'cc', date: d('2027-01-21'), amount: R(500), counterpart: 'Irmão' }),
      ],
    });
    expect(monthPayables(s, today, january).unpaid).toMatchObject([{ kind: 'statement', amount: 74000, thirdParties: 24000 }, { id: 'lent', thirdParties: 500 }]);
  });
  describe('a statement of a month that is over', () => {
    const december = c('2026-12');
    const late = (balances: string[], transactions = [tx('p', { cardId: 'card', date: d('2026-11-10'), amount: R(50000) })]) => base({
      statements: [statement({ referenceMonth: december, closesAt: d('2026-12-03'), dueAt: d('2026-12-10') })], transactions,
      reportedBalances: balances.map((date) => ({ accountId: 'cc', debtId: null, date: d(date), amount: R(1) })),
    });
    const paid = (date: string, amount: number) => tx('pay', { type: 'statement_payment', accountId: 'cc', statementId: 'f', date: d(date), amount: R(amount) });
    it('is still to be paid in the current month, not in its own', () => {
      const s = late(['2026-12-01', '2027-01-12']);
      expect(monthPayables(s, today, january).unpaid).toMatchObject([{ kind: 'statement', id: 'f', referenceMonth: december, amount: 50000, dueAt: '2026-12-10', canPay: true, alreadyPaid: 0 }]);
      expect(monthPayables(s, today, december).unpaid).toEqual([]);
    });
    it('stays in its own month when it is from before the first balance: the projection does not count it', () => {
      const s = late(['2027-01-12']);
      expect(monthPayables(s, today, january).unpaid).toEqual([]);
      expect(monthPayables(s, today, december).unpaid).toHaveLength(1);
    });
    it('the rest can be said not to be owed only after a payment made after the closing, and one still to be made is not paid', () => {
      const market = tx('p', { cardId: 'card', date: d('2026-11-10'), amount: R(50000) });
      const row = (date: string) => monthPayables(late(['2026-12-01', '2027-01-12'], [market, paid(date, 20000)]), today, january).unpaid[0];
      expect(row('2026-12-02')).toMatchObject({ amount: 30000, alreadyPaid: 20000, canSettle: false });
      expect(row('2026-12-09')).toMatchObject({ amount: 30000, alreadyPaid: 20000, canSettle: true });
      expect(row('2027-01-20')).toMatchObject({ amount: 30000, alreadyPaid: 0, canSettle: true });
    });
    it('paid late, the payment is in the month it was made; the rest of a partial one is still to be paid', () => {
      const s = late(['2026-12-01', '2027-01-12'], [tx('p', { cardId: 'card', date: d('2026-11-10'), amount: R(50000) }), paid('2027-01-11', 20000)]);
      expect(monthPayables(s, today, january)).toMatchObject({ unpaid: [{ amount: 30000, alreadyPaid: 20000 }], paid: [{ transactionId: 'pay', amount: 20000 }] });
      expect(monthPayables(s, today, december).paid).toEqual([]);
    });
  });
  it('a past month lists only bills and statements nobody recorded as paid', () => {
    const s = base({
      bills: [bill('Luz', 15)], debts: [{ id: 'loan', description: 'Dívida', rate: R(1) as never, plannedPayment: R(30000), dueDay: 5, priority: 1, paidOffAt: null }],
      reportedBalances: [{ accountId: null, debtId: 'loan', date: d('2026-12-01'), amount: R(500000) }],
    });
    expect(monthPayables(s, today, c('2026-12')).unpaid.map((p) => p.kind)).toEqual(['bill']);
  });
});
