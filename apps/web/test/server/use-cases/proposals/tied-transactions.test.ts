import { describe, expect, it } from 'vitest';
import { tiedTo } from '@/server/use-cases/proposals/tied-transactions';
import { tx } from '../../../../../../packages/core/test/projection/helpers';
import { TODAY, reais } from '../../../fixtures/now-snapshot';

const purchase = tx('p', { cardId: 'card', date: TODAY, amount: reais(10), counterpart: 'Bia' });
const receivables = [{ id: 'r', transactionId: 'p', amount: reais(10), combinedDate: null, paidOffAt: null }];

describe('tiedTo', () => {
  it('a purchase alone, even one that someone still owes, has nothing tied', () => {
    expect(tiedTo({ transactions: [purchase], receivables }, 'p')).toBeNull();
  });
  it('tells a refund from a payback, and only of that purchase', () => {
    const refund = tx('b', { type: 'reversal', reversedId: 'p', date: TODAY, amount: reais(1) });
    const payback = tx('i', { type: 'income', accountId: 'cc', receivableId: 'r', date: TODAY, amount: reais(1) });
    expect(tiedTo({ transactions: [purchase, refund], receivables }, 'p')).toBe('refund');
    expect(tiedTo({ transactions: [purchase, payback], receivables }, 'p')).toBe('payback');
    expect(tiedTo({ transactions: [purchase, refund, payback], receivables }, 'other')).toBeNull();
  });
});
