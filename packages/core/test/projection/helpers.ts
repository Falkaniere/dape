import { cents, referenceMonth, civilDate } from '../../src/types/brands';
import type { ReferenceMonth } from '../../src/types/brands';
import type { AccountSnapshot, CardSnapshot, TransactionSnapshot, Snapshot } from '../../src/projection/snapshot';

export const d = civilDate;
export const c = referenceMonth;
export const R = cents;

export function snapshotEmpty(): Snapshot {
  return {
    accounts: [], reportedBalances: [], cards: [], statements: [], transactions: [], installments: [],
    bills: [], incomes: [], receivables: [], debts: [],
  };
}

export function checkingAccount(id = 'cc', over: Partial<AccountSnapshot> = {}): AccountSnapshot {
  return { id, name: 'Conta Itaú', type: 'checking', inCash: true, inPosition: true, ...over };
}

export function tx(id: string, over: Partial<TransactionSnapshot>): TransactionSnapshot {
  const amount = over.amount ?? cents(1000);
  return {
    id, type: 'expense', amount, totalAmount: over.totalAmount ?? amount, date: d('2027-01-01'),
    accountId: null, cardId: null, destinationAccountId: null, statementId: null, debtId: null,
    billId: null, referenceMonth: null, incomeId: null, receivableId: null, reversedId: null,
    nInstallments: 1, source: 'manual', externalId: null, description: id, category: null, counterpart: null, ...over,
  };
}

export function installment(transactionId: string, number: number, total: number, amount: number, comp: ReferenceMonth) {
  return { transactionId, number, total, amount: cents(amount), statementId: null, dueAt: null, referenceMonth: comp };
}

export function creditCard(id = 'card', over: Partial<CardSnapshot> = {}): CardSnapshot {
  return { id, name: 'Cartão principal', closingDay: 25, dueDay: 5, paymentAccountId: 'cc', archived: false, ...over };
}
