import { ppm } from '../../src/types/brands';
import type { Snapshot } from '../../src/projection/snapshot';
import { c, checkingAccount, d, tx, installment, R, snapshotEmpty } from './helpers';

/** Synthetic golden 01: bank-slip loan (expected values computed by hand, see MAIN_PLAN T18). */
export function golden01(): Snapshot {
  const s = snapshotEmpty();
  s.accounts.push(checkingAccount('cc'));
  s.reportedBalances.push({ accountId: 'cc', debtId: null, date: d('2026-12-31'), amount: R(50000) });
  s.incomes.push({ id: 'salario', type: 'fixed', amount: R(520000), floor: null, day: 5, referenceMonth: null, start: d('2027-01-01'), end: null });
  const monthly = (id: string, amount: number, day: number) => ({
    id, description: id, amount: R(amount), recurrence: 'monthly' as const, dueDay: day, dueMonth: null, start: d('2027-01-01'), end: null,
  });
  s.bills.push(monthly('aluguel', 140000, 5), monthly('luz-condominio', 31000, 18), monthly('internet', 10000, 21), monthly('escola', 64000, 28));
  s.transactions.push(tx('loan', { type: 'expense', amount: R(279000), accountId: 'cc', date: d('2027-01-01'), nInstallments: 9 }));
  for (let i = 1; i <= 9; i++) {
    s.installments.push({ ...installment('loan', i, 9, 31000, c(`2027-0${i}`)), dueAt: d(`2027-0${i}-10`) });
  }
  return s;
}

/** Synthetic golden 02: card + IPVA + revolving (values computed by hand, see MAIN_PLAN T18). */
export function golden02(): Snapshot {
  const s = snapshotEmpty();
  s.accounts.push(checkingAccount('cc'));
  s.reportedBalances.push({ accountId: 'cc', debtId: null, date: d('2027-02-28'), amount: R(20000) });
  s.incomes.push({ id: 'salario', type: 'fixed', amount: R(300000), floor: null, day: 5, referenceMonth: null, start: d('2027-01-01'), end: null });
  s.cards.push({ id: 'cart', name: 'Itaú', closingDay: 3, dueDay: 10, paymentAccountId: 'cc', archived: false });
  s.transactions.push(tx('compra', { type: 'expense', amount: R(40000), cardId: 'cart', date: d('2027-02-20') }));
  s.bills.push({ id: 'ipva', description: 'IPVA', amount: R(60000), recurrence: 'yearly', dueDay: 20, dueMonth: 3, start: d('2026-01-01'), end: null });
  s.debts.push({ id: 'revolving', description: 'Rotativo', rate: ppm(145000), plannedPayment: R(30000), dueDay: 15, priority: 1, paidOffAt: null });
  s.reportedBalances.push({ accountId: null, debtId: 'revolving', date: d('2027-02-28'), amount: R(300000) });
  return s;
}

