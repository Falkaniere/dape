import { lastValidDay, referenceMonthOf } from '../calendar/dates';
import { nationalBankHolidays } from '../calendar/holidays';
import { applyMonthInterest } from '../interest/apply-month-interest';
import { debtBalance } from '../projection/balances';
import { billPayments } from '../projection/project';
import type { HolidaysByYear, Snapshot, TransactionSnapshot } from '../projection/snapshot';
import { statementDates } from '../calendar/purchase-statement';
import { unpaidStatements } from '../statement/unpaid-statements';
import { add, cents } from '../types/brands';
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
  /** Day the statement closes, while it still receives purchases. */
  openUntil: CivilDate | null;
  /** A payment can be recorded. An installment leaves the account by itself; an open statement is not settled by a payment. */
  canPay: boolean;
}

export interface PaidItem {
  kind: 'bill' | 'statement' | 'debt';
  transactionId: string;
  name: string;
  amount: Cents;
  date: CivilDate;
}

export interface MonthPayables {
  referenceMonth: ReferenceMonth;
  /** By due date. */
  unpaid: Payable[];
  unpaidTotal: Cents;
  /** Only with a recorded payment, by the day it was paid. */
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
    return [{ kind: 'bill', id: b.id, name: b.description, referenceMonth: month, amount: occurrence.amount, dueAt: occurrence.due, accountId: null, openUntil: null, canPay: true }];
  });
}

function dueStatements(s: Snapshot, today: CivilDate, month: ReferenceMonth, holidaysByYear: HolidaysByYear): Payable[] {
  return unpaidStatements(s, holidaysByYear).filter((f) => referenceMonthOf(f.dueAt) === month).map((f) => {
    const open = f.closesAt >= today;
    return {
      kind: 'statement', id: f.statementId ?? f.cardId, name: s.cards.find((c) => c.id === f.cardId)?.name ?? '', referenceMonth: f.referenceMonth, amount: f.owed,
      dueAt: f.dueAt, accountId: f.accountId, openUntil: open ? f.closesAt : null, canPay: f.statementId !== null && !open,
    };
  });
}

/** What was agreed to leave the account by itself: booklet installments and payments dated ahead. */
function accountInstallments(s: Snapshot, today: CivilDate, month: ReferenceMonth): Payable[] {
  const leaving = (t: TransactionSnapshot): { dueAt: CivilDate; amount: Cents }[] =>
    t.nInstallments <= 1 ? [{ dueAt: t.date, amount: t.totalAmount }]
    : s.installments.filter((i) => i.transactionId === t.id).map((i) => ({ dueAt: i.dueAt ?? t.date, amount: i.amount }));
  return s.transactions.filter((t) => t.type === 'expense' && t.accountId !== null && t.billId === null).flatMap((t) =>
    leaving(t).filter((i) => i.dueAt > today && referenceMonthOf(i.dueAt) === month).map(({ dueAt, amount }): Payable => ({
      kind: 'installment', id: t.id, name: t.description, referenceMonth: month, amount, dueAt, accountId: t.accountId, openUntil: null, canPay: false,
    })));
}

function plannedDebtPayments(s: Snapshot, today: CivilDate, month: ReferenceMonth): Payable[] {
  return s.debts.filter((d) => d.paidOffAt === null || d.paidOffAt > today).flatMap((d): Payable[] => {
    const balance = debtBalance(s, d.id, today);
    if (!balance.ok || d.plannedPayment === null) return [];
    const paid = total(s.transactions.filter((t) => t.type === 'debt_payment' && t.debtId === d.id && referenceMonthOf(t.date) === month).map((t) => ({ amount: t.totalAmount })));
    const owed = d.rate === null ? balance.value : applyMonthInterest(balance.value, d.rate).balance;
    const left = Math.min(d.plannedPayment - paid, owed);
    if (left <= 0) return [];
    return [{
      kind: 'debt', id: d.id, name: d.description, referenceMonth: month, amount: cents(left), dueAt: d.dueDay === null ? null : lastValidDay(month, d.dueDay),
      accountId: null, openUntil: null, canPay: true,
    }];
  });
}

function paidItems(s: Snapshot, month: ReferenceMonth, holidaysByYear: HolidaysByYear): PaidItem[] {
  const item = (kind: PaidItem['kind'], t: TransactionSnapshot, name: string | undefined): PaidItem =>
    ({ kind, transactionId: t.id, name: name ?? t.description, amount: t.totalAmount, date: t.date });
  return s.transactions.flatMap((t): PaidItem[] => {
    if (t.billId !== null && t.referenceMonth === month) return [item('bill', t, s.bills.find((b) => b.id === t.billId)?.description)];
    if (t.type === 'debt_payment' && referenceMonthOf(t.date) === month) return [item('debt', t, s.debts.find((d) => d.id === t.debtId)?.description)];
    const statement = t.type === 'statement_payment' ? s.statements.find((f) => f.id === t.statementId) : undefined;
    const card = s.cards.find((c) => c.id === statement?.cardId);
    if (!statement || !card) return [];
    const { dueAt } = statementDates(statement.referenceMonth, card, s.statements.filter((f) => f.cardId === card.id), holidaysByYear);
    return referenceMonthOf(dueAt) === month ? [item('statement', t, card.name)] : [];
  });
}

/**
 * What has to be paid in a month, and what already was. The same months as the projection: a bill belongs to its reference
 * month, everything else to the month it is due. A month that is over only has the bills and statements nobody recorded as paid.
 */
export function monthPayables(s: Snapshot, today: CivilDate, month: ReferenceMonth, holidaysByYear: HolidaysByYear = nationalBankHolidays): MonthPayables {
  const ahead = month < referenceMonthOf(today) ? [] : [...accountInstallments(s, today, month), ...plannedDebtPayments(s, today, month)];
  const order = (p: Payable): string => `${p.dueAt ?? '9999-12-31'}|${p.name}`;
  const unpaid = [...unpaidBills(s, month, holidaysByYear), ...dueStatements(s, today, month, holidaysByYear), ...ahead].sort((a, b) => (order(a) < order(b) ? -1 : 1));
  const paid = paidItems(s, month, holidaysByYear).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.name < b.name ? -1 : 1));
  return { referenceMonth: month, unpaid, unpaidTotal: total(unpaid), paid, paidTotal: total(paid) };
}
