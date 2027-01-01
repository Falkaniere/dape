import { describe, expect, it } from 'vitest';
import { statementToPay } from '@/server/use-cases/documents/pay-statement';
import { civilDate } from '@dape/core';
import type { Snapshot } from '@dape/core';

const card = { id: 'c', name: 'Visa', closingDay: 3, dueDay: 10, paymentAccountId: 'a', archived: false };
const statement = { id: 's', cardId: 'c', referenceMonth: '2027-01', closesAt: civilDate('2027-01-03'), dueAt: civilDate('2027-01-11'), reportedTotal: null };
const snapshot = (transactions: unknown[] = []) => ({
  cards: [card], statements: [statement],
  transactions: [{ id: 't', type: 'expense', cardId: 'c', accountId: null, date: civilDate('2026-12-20'), totalAmount: 5000 }, ...transactions],
  installments: [{ transactionId: 't', number: 1, total: 1, amount: 5000, statementId: 's', dueAt: null, referenceMonth: '2027-01' }],
}) as unknown as Snapshot;

const payment = (totalAmount: number) => ({ id: 'p', type: 'statement_payment', statementId: 's', cardId: null, date: civilDate('2027-01-08'), totalAmount });

describe('statementToPay', () => {
  it('is the calculated total of the statement, paid from the card account', () => {
    expect(statementToPay(snapshot(), 'c', '2027-01')).toEqual({ statementId: 's', accountId: 'a', total: 5000, dueAt: '2027-01-11' });
  });

  it('after a partial payment, it is only the rest', () => {
    expect(statementToPay(snapshot([payment(2000)]), 'c', '2027-01')?.total).toBe(3000);
  });

  it('is null when the statement is already paid or does not exist', () => {
    expect(statementToPay(snapshot([payment(5000)]), 'c', '2027-01')).toBeNull();
    expect(statementToPay(snapshot(), 'c', '2027-02')).toBeNull();
  });
});
