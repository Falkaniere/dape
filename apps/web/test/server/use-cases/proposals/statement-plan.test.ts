import { describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import type { ReferenceMonth } from '@dape/core';
import { duplicateAmount, currentStatementMonth, installmentsToRecord } from '@/server/use-cases/proposals/statement-plan';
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

  it('records only the installments before the ones a newer statement recorded', () => {
    const data = { amount: 80000, totalAmount: 80000, installments: 10, paymentMethodId: 'c', documentInstallment: { number: 3, total: 10 } } as ProposalData;
    const plan = (over: object = {}, t: object = {}) => ({
      transactions: [{ id: 't', type: 'expense', cardId: 'c', ...t }],
      installments: [6, 5, 7].map((number) => ({ transactionId: 't', number, total: 10, amount: 10000, referenceMonth: `2027-0${number - 2}`, ...over })),
    }) as unknown as Parameters<typeof installmentsToRecord>[2];
    const count = (s: ReturnType<typeof plan>) => installmentsToRecord(data, '2027-01' as ReferenceMonth, s);
    expect(count(plan())).toBe(2);
    expect(count({ transactions: [], installments: [] })).toBe(8);
    for (const other of [plan({ amount: 10001 }), plan({ total: 12 }), plan({ referenceMonth: '2027-09' }), plan({}, { cardId: 'x' }), plan({ number: 3, referenceMonth: '2027-01' })]) expect(count(other)).toBe(8);
    expect(installmentsToRecord({ ...data, installments: 1, documentInstallment: null }, '2027-01' as ReferenceMonth, plan())).toBe(1);
  });

  it('compares duplicates by one installment only for statement plans', () => {
    const data = { amount: 80000, totalAmount: 80000, installments: 10, documentInstallment: { number: 3, total: 10 } } as ProposalData;
    expect(duplicateAmount(data)).toBe(10000);
    expect(duplicateAmount({ ...data, documentInstallment: null })).toBe(80000);
  });
});
