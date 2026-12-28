import { addDays, firstDay, referenceMonthOf } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import { billOccurrence } from '../occurrences/bills';
import { monthIncome } from '../occurrences/incomes';
import { anchorDate } from '../projection/balances';
import { cashMovements } from '../projection/effects';
import { billPayments, incomeReceipts } from '../projection/project';
import type { HolidaysByYear, Snapshot } from '../projection/snapshot';
import { cents } from '../types/brands';
import type { Cents, CivilDate } from '../types/brands';
import { overdueStatements } from './unpaid-statements';

export interface DueDate {
  /** Day the statement leaves the account. */
  dueAt: CivilDate;
  /** Balance at the start of that month, or the one of today when it is the current month. */
  monthStart: Cents;
  /** What is still estimated for the statements that leave up to that day. */
  statementEstimate: Cents;
  /** Debt payments that leave in the month. */
  debtPayments: Cents;
}

/**
 * Balance right after the statement is paid: only what enters and leaves UP TO that day. A month can end well and still
 * be short on the due date, when the income arrives later. Account spending is not estimated by day, so it stays out.
 */
export function dueDateBalance(s: Snapshot, today: CivilDate, due: DueDate, holidaysByYear: HolidaysByYear = nationalBankHolidays): Cents {
  const month = referenceMonthOf(due.dueAt);
  const cash = s.accounts.filter((a) => a.inCash).map((a) => a.id);
  const [oldestAnchor = today] = cash.flatMap((id) => anchorDate(s, id, today) ?? []).sort();
  const from = month === referenceMonthOf(today) ? addDays(today, 1) : firstDay(month);

  const receipts = incomeReceipts(s);
  const incomes = s.incomes.reduce((total, i) => {
    const income = monthIncome(i, month, receipts);
    const arrives = income !== null && income.source !== 'received' && income.date > oldestAnchor && income.date <= due.dueAt;
    return arrives ? total + income.amount : total;
  }, 0);
  const payments = billPayments(s);
  const holidays = holidaysByYear(Number(month.slice(0, 4)));
  const bills = s.bills.reduce((total, b) => {
    const bill = billOccurrence(b, month, payments, holidays);
    return bill !== null && !bill.paid && bill.due <= due.dueAt ? total + bill.amount : total;
  }, 0);
  const movements = cashMovements(s, from, due.dueAt, holidaysByYear)
    .filter((m) => cash.includes(m.accountId))
    .reduce((total, m) => total + m.amount, 0);
  const overdue = overdueStatements(s, today, holidaysByYear)
    .filter((f) => referenceMonthOf(f.dueAt) === month)
    .reduce((total, f) => total + f.owed, 0);
  const day = Number(due.dueAt.slice(8, 10));
  const paidThisMonth = (debtId: string): number => s.transactions
    .filter((t) => t.type === 'debt_payment' && t.debtId === debtId && referenceMonthOf(t.date) === month)
    .reduce((total, t) => total + t.totalAmount, 0);
  const planned = s.debts
    .filter((d) => d.paidOffAt === null && d.dueDay !== null && d.dueDay <= day)
    .reduce((total, d) => total + Math.max(0, (d.plannedPayment ?? 0) - paidThisMonth(d.id)), 0);

  return cents(due.monthStart + incomes + movements - bills - overdue - Math.min(planned, due.debtPayments) - due.statementEstimate);
}
