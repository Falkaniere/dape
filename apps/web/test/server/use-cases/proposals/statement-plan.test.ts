import { describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import type { ReferenceMonth } from '@dape/core';
import { duplicateAmount, currentStatementMonth } from '@/server/use-cases/proposals/statement-plan';
import type { ProposalData } from '@/server/validation/transaction-input';

const card = { id: 'c', name: 'Visa', closingDay: 3, dueDay: 10, paymentAccountId: 'a', archived: false };

describe('statement plan', () => {
  it('puts the printed installment on the statement it was read from', () => {
    const month = currentStatementMonth({ date: civilDate('2026-11-05'), card, statements: [], statementMonth: '2027-01' as ReferenceMonth, documentInstallment: { number: 3 } });
    expect(month).toBe('2027-01');
  });

  it('without the statement, counts forward from the purchase', () => {
    expect(currentStatementMonth({ date: civilDate('2026-11-05'), card, statements: [], statementMonth: null, documentInstallment: { number: 3 } })).toBe('2027-02');
  });

  it('compares duplicates by one installment only for statement plans', () => {
    const data = { amount: 80000, totalAmount: 80000, installments: 10, documentInstallment: { number: 3, total: 10 } } as ProposalData;
    expect(duplicateAmount(data)).toBe(10000);
    expect(duplicateAmount({ ...data, documentInstallment: null })).toBe(80000);
  });
});
