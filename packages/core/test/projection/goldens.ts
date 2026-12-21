import { ppm } from '../../src/types/brands';
import type { Snapshot } from '../../src/projection/snapshot';
import { c, checkingAccount, d, entry, installment, R, snapshotEmpty } from './helpers';

/** Synthetic golden 01: boleto loan (expected values computed by hand, see MAIN_PLAN T18). */
export function golden01(): Snapshot {
  const s = snapshotEmpty();
  s.accounts.push(checkingAccount('cc'));
  s.balancesProvided.push({ accountId: 'cc', debtId: null, date: d('2026-12-31'), value: R(50000) });
  s.incomes.push({ id: 'salary', type: 'fixed', value: R(520000), floor: null, day: 5, period: null, start: d('2027-01-01'), end: null });
  const monthly = (id: string, value: number, day: number) => ({
    id, description: id, value: R(value), recurrence: 'monthly' as const, dayDueDate: day, monthDueDate: null, start: d('2027-01-01'), end: null,
  });
  s.commitments.push(monthly('rent', 140000, 5), monthly('electricity-condo', 31000, 18), monthly('internet', 10000, 21), monthly('school', 64000, 28));
  s.entries.push(entry('loan', { type: 'expense', value: R(279000), accountId: 'cc', date: d('2027-01-01'), nInstallments: 9 }));
  for (let i = 1; i <= 9; i++) {
    s.installments.push({ ...installment('loan', i, 9, 31000, c(`2027-0${i}`)), dueAt: d(`2027-0${i}-10`) });
  }
  return s;
}

/** Synthetic golden 02: card + IPVA + revolving credit (values computed by hand, see MAIN_PLAN T18). */
export function golden02(): Snapshot {
  const s = snapshotEmpty();
  s.accounts.push(checkingAccount('cc'));
  s.balancesProvided.push({ accountId: 'cc', debtId: null, date: d('2027-02-28'), value: R(20000) });
  s.incomes.push({ id: 'salary', type: 'fixed', value: R(300000), floor: null, day: 5, period: null, start: d('2027-01-01'), end: null });
  s.cards.push({ id: 'cart', name: 'Itaú', dayClosing: 3, dayDueDate: 10, accountPaymentId: 'cc' });
  s.entries.push(entry('purchase', { type: 'expense', value: R(40000), cardId: 'cart', date: d('2027-02-20') }));
  s.commitments.push({ id: 'ipva', description: 'IPVA', value: R(60000), recurrence: 'yearly', dayDueDate: 20, monthDueDate: 3, start: d('2026-01-01'), end: null });
  s.debts.push({ id: 'revolving', description: 'Rotativo', rate: ppm(145000), paymentPlanned: R(30000), dayDueDate: 15, priority: 1, settledAt: null });
  s.balancesProvided.push({ accountId: null, debtId: 'revolving', date: d('2027-02-28'), value: R(300000) });
  return s;
}

