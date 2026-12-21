import { describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import type { ReferenceMonth } from '@dape/core';
import { duplicateAmount, firstStatementMonth } from '@/server/use-cases/proposals/statement-plan';
import type { ProposalData } from '@/server/validation/transaction-input';

const card = { id: 'c', name: 'Visa', closingDay: 3, dueDay: 10, paymentAccountId: 'a' };

describe('statement plan', () => {
  it('counts the first month back from the statement the installment was read on', () => {
    const month = firstStatementMonth({ date: civilDate('2026-11-05'), card, statements: [], statementMonth: '2027-01' as ReferenceMonth, documentInstallment: { number: 3 } });
    expect(month).toBe('2026-11');
  });

  it('compares duplicates by one installment only for statement plans', () => {
    const data = { amount: 100000, totalAmount: 100000, installments: 10, documentInstallment: { number: 3, total: 10 } } as ProposalData;
    expect(duplicateAmount(data)).toBe(10000);
    expect(duplicateAmount({ ...data, documentInstallment: null })).toBe(100000);
  });
});
