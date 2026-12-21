import { cents, period, dateCivil } from '../../src/types/brands';
import type { Period } from '../../src/types/brands';
import type { AccountSnapshot, EntrySnapshot, Snapshot } from '../../src/projection/snapshot';

export const d = dateCivil;
export const c = period;
export const R = cents;

export function snapshotEmpty(): Snapshot {
  return {
    accounts: [], balancesProvided: [], cards: [], invoices: [], entries: [], installments: [],
    commitments: [], incomes: [], receivable: [], debts: [],
  };
}

export function checkingAccount(id = 'cc', about: Partial<AccountSnapshot> = {}): AccountSnapshot {
  return { id, name: 'Conta Itaú', type: 'checking', entersInCash: true, entersInPosition: true, ...about };
}

export function entry(id: string, about: Partial<EntrySnapshot>): EntrySnapshot {
  const value = about.value ?? cents(1000);
  return {
    id, type: 'expense', value, valueTotal: about.valueTotal ?? value, date: d('2027-01-01'),
    accountId: null, cardId: null, accountDestinationId: null, invoiceId: null, debtId: null,
    commitmentId: null, period: null, incomeId: null, receivableId: null, reversesId: null,
    nInstallments: 1, source: 'manual', idExternal: null, description: id, ...about,
  };
}

export function installment(entryId: string, number: number, total: number, value: number, comp: Period) {
  return { entryId, number, total, value: cents(value), invoiceId: null, dueAt: null, period: comp };
}
