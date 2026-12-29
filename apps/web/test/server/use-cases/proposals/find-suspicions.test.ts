import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@dape/core';
import { findSuspicions, pairSuspicion, suspicionKey } from '@/server/use-cases/proposals/find-suspicions';
import type { ProposalData } from '@/server/validation/transaction-input';
import { creditCard, d, snapshotEmpty, tx } from '../../../../../../packages/core/test/projection/helpers';

const line: ProposalData = {
  type: 'expense', amount: 8490, totalAmount: 8490, description: 'Uber', date: '2027-02-21', paymentMethodId: 'card', paymentMethodType: 'card',
  destinationId: null, installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null,
  source: 'pdf', kind: 'transaction', transactionProposalId: null, documentInstallment: null, statementMonth: null,
};
const trip = (id: string) => tx(id, { cardId: 'card', date: d('2027-02-21'), amount: 8490 as never });
const snapshot: Snapshot = { ...snapshotEmpty(), cards: [creditCard()], transactions: [trip('a'), trip('b')] };

describe('pairSuspicion', () => {
  it('pairs equal lines with equal transactions, and repeats only when there are more lines', () => {
    const taken = new Set<string>();
    expect([1, 2, 3].map(() => pairSuspicion(line, snapshot, taken))).toEqual(['a', 'b', 'a']);
  });
  it('is null when nothing looks like the line', () => {
    expect(pairSuspicion({ ...line, amount: 1, totalAmount: 1 }, snapshot, new Set())).toBeNull();
  });
});

describe('suspicionKey', () => {
  it('tells the installments of a plan apart', () => {
    expect(suspicionKey('a', { documentInstallment: { number: 3, total: 10 } })).not.toBe(suspicionKey('a', { documentInstallment: { number: 4, total: 10 } }));
  });
});

describe('findSuspicions', () => {
  it('does not compare a line without a payment method', () => {
    expect(findSuspicions({ ...line, paymentMethodId: null }, snapshot)).toEqual([]);
  });
});
