import { addDays, lastValidDay, referenceMonthOf } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import { hasClosed } from '../calendar/purchase-statement';
import { debtSchedule } from '../projection/debt-schedule';
import { calculatedStatements } from '../projection/effects';
import { billPayments } from '../projection/project';
import type { HolidaysByYear, Snapshot, TransactionSnapshot } from '../projection/snapshot';
import { statementBreakdown, takeFrom } from '../statement/statement-breakdown';
import { paymentsAfterClosing, statementDepartures } from '../statement/statement-departures';
import { leavingMonth, leavingStatements, unpaidStatements } from '../statement/unpaid-statements';
import type { UnpaidStatement } from '../statement/unpaid-statements';
import { ZERO, add, cents } from '../types/brands';
import type { Cents, CivilDate, ReferenceMonth } from '../types/brands';
import { billOccurrence } from './bills';

export interface Payable {
  kind: 'bill' | 'statement' | 'installment' | 'debt';
  /** Bill, statement or debt; the purchase, for an installment. A statement not stored yet uses its card. */
  id: string;
  /** Description of the bill, debt or purchase; name of the card, for a statement. */
  name: string;
  referenceMonth: ReferenceMonth;
  amount: Cents;
  /** null: a debt without an agreed day. */
  dueAt: CivilDate | null;
  /** Account it leaves from, when it is already known. */
  accountId: string | null;
  /** Last day that still goes to the statement (the day before the closing), while it receives purchases. */
  openUntil: CivilDate | null;
  /** Part of a statement, or a whole installment, that belongs to someone else. */
  thirdParties: Cents;
  /** Paid of a closed statement up to today, without settling it. */
  alreadyPaid: Cents;
  /** A partly paid statement whose rest the user can say is not owed. */
  canSettle: boolean;
  /** A payment can be recorded. An installment leaves the account by itself; an open statement is not settled by a payment; a debt
   * payment counts in the month it is made, so next month's cannot be recorded ahead. */
  canPay: boolean;
}

export interface PaidItem {
  kind: 'bill' | 'statement' | 'debt';
  transactionId: string;
  name: string;
  amount: Cents;
  date: CivilDate;
  /** Paid with a card: it leaves the account with that statement, so it is not in `paidTotal`. */
  onCard: boolean;
}

export interface MonthPayables {
  referenceMonth: ReferenceMonth;
  /** By due date. */
  unpaid: Payable[];
  unpaidTotal: Cents;
  /** Only with a recorded payment, by the day it was paid. An advance on a statement still unpaid is here too. */
  paid: PaidItem[];
  paidTotal: Cents;
}

const total = (items: readonly { amount: Cents }[]): Cents => add(...items.map((i) => i.amount));

function unpaidBills(s: Snapshot, month: ReferenceMonth, holidaysByYear: HolidaysByYear): Payable[] {
  const year = Number(month.slice(0, 4));
  const holidays = new Set([...holidaysByYear(year), ...holidaysByYear(year + 1)]);
  const payments = billPayments(s);
  return s.bills.flatMap((b): Payable[] => {
    const occurrence = billOccurrence(b, month, payments, holidays);
    if (occurrence === null || occurrence.paid) return [];
    return [{ kind: 'bill', id: b.id, name: b.description, referenceMonth: month, amount: occurrence.amount, dueAt: occurrence.due, accountId: null, openUntil: null, thirdParties: ZERO, alreadyPaid: ZERO, canSettle: false, canPay: true }];
  });
}

function dueStatements(s: Snapshot, today: CivilDate, month: ReferenceMonth, holidaysByYear: HolidaysByYear): Payable[] {
  const calculated = calculatedStatements(s, holidaysByYear);
  const ofOthers = ({ cardId, referenceMonth, owed }: UnpaidStatement): Cents => {
    const statement = calculated.find((c) => c.cardId === cardId && c.referenceMonth === referenceMonth);
    if (statement === undefined) return ZERO;
    const { spending, installments, thirdPartyTotal } = statementBreakdown(statement.lines);
    const advanced = takeFrom({ spending, installments, thirdParties: thirdPartyTotal }, statement.total - owed);
    return cents(Math.max(0, thirdPartyTotal - advanced.thirdParties));
  };
  const leaving = new Set(leavingStatements(s, today, holidaysByYear).map((f) => `${f.cardId}|${f.referenceMonth}`));
  const monthOf = (f: UnpaidStatement): ReferenceMonth => (leaving.has(`${f.cardId}|${f.referenceMonth}`) ? leavingMonth(f.dueAt, today) : referenceMonthOf(f.dueAt));
  const paidUntilToday = (id: string | null): Cents =>
    total(s.transactions.filter((t) => t.type === 'statement_payment' && id !== null && t.statementId === id && t.date <= today).map((t) => ({ amount: t.totalAmount })));
  return unpaidStatements(s, holidaysByYear).filter((f) => monthOf(f) === month).map((f) => {
    const open = !hasClosed(f.closesAt, today);
    return {
      kind: 'statement', id: f.statementId ?? f.cardId, name: s.cards.find((c) => c.id === f.cardId)?.name ?? '', referenceMonth: f.referenceMonth, amount: f.owed,
      dueAt: f.dueAt, accountId: f.accountId, openUntil: open ? addDays(f.closesAt, -1) : null, thirdParties: ofOthers(f),
      alreadyPaid: open ? ZERO : paidUntilToday(f.statementId), canSettle: !open && f.statementId !== null && paymentsAfterClosing(s, f.statementId).length > 0, canPay: f.statementId !== null && !open,
    };
  });
}

/** What was agreed to leave the day-to-day accounts by itself: booklet installments and payments dated ahead. */
function accountInstallments(s: Snapshot, today: CivilDate, month: ReferenceMonth): Payable[] {
  const inCash = new Set(s.accounts.filter((a) => a.inCash).map((a) => a.id));
  const leaving = (t: TransactionSnapshot): { dueAt: CivilDate; amount: Cents }[] =>
    t.nInstallments <= 1 ? [{ dueAt: t.date, amount: t.totalAmount }]
    : s.installments.filter((i) => i.transactionId === t.id).map((i) => ({ dueAt: i.dueAt ?? t.date, amount: i.amount }));
  return s.transactions.filter((t) => t.type === 'expense' && t.accountId !== null && inCash.has(t.accountId) && t.billId === null).flatMap((t) =>
    leaving(t).filter((i) => i.dueAt > today && referenceMonthOf(i.dueAt) === month).map(({ dueAt, amount }): Payable => ({
      kind: 'installment', id: t.id, name: t.description, referenceMonth: month, amount, dueAt, accountId: t.accountId, openUntil: null, thirdParties: t.counterpart === null ? ZERO : amount, alreadyPaid: ZERO, canSettle: false, canPay: false,
    })));
}

/** The planned payments, as the projection sees them: next month's already counts on this month's being made. */
function plannedDebtPayments(s: Snapshot, today: CivilDate, month: ReferenceMonth): Payable[] {
  const current = referenceMonthOf(today);
  const monthsAhead = (Number(month.slice(0, 4)) - Number(current.slice(0, 4))) * 12 + Number(month.slice(5, 7)) - Number(current.slice(5, 7));
  return s.debts.filter((d) => d.paidOffAt === null || d.paidOffAt > today).flatMap((d): Payable[] => {
    const planned = debtSchedule(s, d, today, monthsAhead + 1)?.find((m) => m.referenceMonth === month)?.planned ?? ZERO;
    if (planned === 0) return [];
    return [{
      kind: 'debt', id: d.id, name: d.description, referenceMonth: month, amount: planned, dueAt: d.dueDay === null ? null : lastValidDay(month, d.dueDay),
      accountId: null, openUntil: null, thirdParties: ZERO, alreadyPaid: ZERO, canSettle: false, canPay: month === current,
    }];
  });
}

function paidItems(s: Snapshot, month: ReferenceMonth, holidaysByYear: HolidaysByYear): PaidItem[] {
  const item = (kind: PaidItem['kind'], t: TransactionSnapshot, name: string | undefined): PaidItem =>
    ({ kind, transactionId: t.id, name: name ?? t.description, amount: t.totalAmount, date: t.date, onCard: t.cardId !== null });
  const departure = statementDepartures(s, holidaysByYear);
  return s.transactions.flatMap((t): PaidItem[] => {
    if (t.billId !== null && t.referenceMonth === month) return [item('bill', t, s.bills.find((b) => b.id === t.billId)?.description)];
    if (t.type === 'debt_payment' && referenceMonthOf(t.date) === month) return [item('debt', t, s.debts.find((d) => d.id === t.debtId)?.description)];
    const statement = t.type === 'statement_payment' ? s.statements.find((f) => f.id === t.statementId) : undefined;
    const card = s.cards.find((c) => c.id === statement?.cardId);
    if (!statement || !card) return [];
    const dueAt = departure(card.id, statement.referenceMonth)?.dueAt;
    // Paid after its month was over, it is in the month the money left.
    return dueAt !== undefined && leavingMonth(dueAt, t.date) === month ? [item('statement', t, card.name)] : [];
  });
}

/**
 * What has to be paid in a month, and what already was. The same months as the projection: a bill belongs to its reference
 * month, a late statement to the current one, everything else to the month it is due. A month that is over only has the bills
 * nobody recorded as paid, and the statements from before the first reported balance.
 */
export function monthPayables(s: Snapshot, today: CivilDate, month: ReferenceMonth, holidaysByYear: HolidaysByYear = nationalBankHolidays): MonthPayables {
  const ahead = month < referenceMonthOf(today) ? [] : [...accountInstallments(s, today, month), ...plannedDebtPayments(s, today, month)];
  const order = (p: Payable): string => `${p.dueAt ?? '9999-12-31'}|${p.name}`;
  const unpaid = [...unpaidBills(s, month, holidaysByYear), ...dueStatements(s, today, month, holidaysByYear), ...ahead].sort((a, b) => (order(a) < order(b) ? -1 : 1));
  const paid = paidItems(s, month, holidaysByYear).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.name < b.name ? -1 : 1));
  return { referenceMonth: month, unpaid, unpaidTotal: total(unpaid), paid, paidTotal: total(paid.filter((p) => !p.onCard)) };
}
