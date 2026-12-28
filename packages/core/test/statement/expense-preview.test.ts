import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { addDays } from '../../src/calendar/dates';
import { nationalBankHolidays } from '../../src/calendar/holidays';
import { statementDefaultDates } from '../../src/calendar/purchase-statement';
import type { SimulatedPurchase } from '../../src/projection/apply-simulated-purchase';
import type { Snapshot } from '../../src/projection/snapshot';
import { previewExpense } from '../../src/statement/expense-preview';
import { statementOutlook } from '../../src/statement/statement-outlook';
import { R, c, d, installment, tx } from '../projection/helpers';
import { TODAY, briefEstimates, briefSnapshot, categoryCeilings, reais } from '../reference/brief-snapshot';

const groceries: SimulatedPurchase = { amount: reais(84.9), nInstallments: 1, rate: null, paymentMethod: { cardId: 'card' }, date: TODAY };
const preview = (over: Partial<SimulatedPurchase> = {}, s: Snapshot = briefSnapshot) => previewExpense(s, TODAY, briefEstimates, categoryCeilings, { ...groceries, ...over });
const over = (p: ReturnType<typeof preview>, category: string) => p.overCeiling.find((x) => x.category === category)?.amount ?? null;

describe('previewExpense', () => {
  it('groceries of R$ 84,90 in the brief: the statement of 5 February, R$ 238,10 still fit, Mercado R$ 164,90 over', () => {
    const p = preview();
    expect(p).toMatchObject({ dueAt: '2027-02-05', installment: reais(84.9), fits: { before: reais(323), after: reais(238.1) } });
    expect([over(p, 'mercado'), over(p, 'transporte')]).toEqual([reais(164.9), null]);
  });
  it('exactly at the ceiling is not over it', () => {
    expect(over(preview({ amount: reais(90) }), 'transporte')).toBeNull();
    expect(over(preview({ amount: reais(90.01) }), 'transporte')).toBe(1);
  });
  it('in installments only the first weighs on the statement, and none on the category', () => {
    expect(preview({ amount: reais(1800), nInstallments: 10 })).toMatchObject({ installment: reais(180), fits: { after: reais(143) }, overCeiling: [] });
  });
  it('bought for someone else: the bank charges it, the category does not count it', () => {
    expect(preview({ counterpart: 'Irmão' })).toMatchObject({ fits: { after: reais(238.1) }, overCeiling: [] });
  });
  it('a purchase of an earlier statement does not change what fits in the open one', () => {
    expect(preview({ date: d('2026-12-20') })).toMatchObject({ dueAt: '2027-01-05', fits: { before: reais(323), after: reais(323) }, overCeiling: [] });
  });
  it('from the account there is no statement, and the ceiling goes down by what leaves', () => {
    expect(preview({ paymentMethod: { accountId: 'cc' }, date: d('2027-01-14') })).toMatchObject({ dueAt: null, fits: { after: reais(238.1) }, overCeiling: [] });
  });
  it('without a card the categories are the ones of the month, and there is no ceiling', () => {
    const p = preview({ amount: reais(1200), paymentMethod: { accountId: 'cc' } }, { ...briefSnapshot, cards: [], statements: [], transactions: [], installments: [] });
    expect(p.fits).toBeNull();
    expect(over(p, 'mercado')).toBe(reais(100));
  });
  it('a late purchase of a statement already due becomes unpaid, and that leaves the balance too', () => {
    const today = d('2027-02-07');
    const s: Snapshot = { ...briefSnapshot, cards: briefSnapshot.cards.map((x) => ({ ...x, closingDay: 31, dueDay: 2 })), statements: [], transactions: [], installments: [], reportedBalances: briefSnapshot.reportedBalances.map((b) => ({ ...b, date: today })) };
    const p = previewExpense(s, today, briefEstimates, categoryCeilings, { ...groceries, amount: reais(500), date: d('2027-01-23') });
    expect(p.dueAt).toBe('2027-02-02');
    expect((p.fits?.before ?? 0) - (p.fits?.after ?? 0)).toBe(reais(500));
  });
  const [card] = briefSnapshot.cards;
  it('is what the statement says after recording', () => {
    const expense = fc.record({ amount: fc.integer({ min: 1, max: 900_000 }), days: fc.integer({ min: 0, max: 60 }), mine: fc.boolean(), onCard: fc.boolean() });
    fc.assert(fc.property(expense, ({ amount, days, mine, onCard }) => {
      const [date, counterpart] = [addDays(TODAY, -days), mine ? null : 'Ana'];
      const p = preview({ amount: R(amount), date, counterpart, paymentMethod: onCard ? { cardId: 'card' } : { accountId: 'cc' } });
      const month = p.dueAt === null ? c('2027-01') : c(p.dueAt.slice(0, 7));
      const recorded: Snapshot = {
        ...briefSnapshot,
        transactions: [...briefSnapshot.transactions, tx('new', { amount: R(amount), date, counterpart, cardId: onCard ? 'card' : null, accountId: onCard ? null : 'cc' })],
        installments: onCard ? [...briefSnapshot.installments, installment('new', 1, 1, amount, month)] : briefSnapshot.installments,
        statements: [...briefSnapshot.statements, ...(onCard && !briefSnapshot.statements.some((f) => f.referenceMonth === month) && card ? [{ id: 'new', cardId: 'card', referenceMonth: month, ...statementDefaultDates(month, card, nationalBankHolidays(Number(month.slice(0, 4)))), reportedTotal: null }] : [])],
      };
      const o = statementOutlook(recorded, TODAY, briefEstimates);
      expect(o.type === 'complete' && o.left).toBe(p.fits?.after);
    }));
  });
});
