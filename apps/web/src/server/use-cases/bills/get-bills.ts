import {
  addMonths, anchorDate, applyMonthInterest, debtBalance, debtEvolution, installmentPlans, installmentRelief, monthPayables, monthRanges, referenceMonthOf,
} from '@dape/core';
import type { Cents, CivilDate, InstallmentPlans, InstallmentRelief, MonthPayables, MonthRange, Payable, Ppm, ReferenceMonth, Snapshot } from '@dape/core';

/** Account a payment can leave from. */
export interface PayingAccount {
  id: string;
  name: string;
  /** Day of the last reported balance: a payment up to it is taken as already inside. */
  balanceDate: CivilDate | null;
}

export interface GrowingDebt {
  id: string;
  name: string;
  balance: Cents | null;
  balanceDate: CivilDate | null;
  rate: Ppm | null;
  /** What one month of interest costs today. */
  monthInterest: Cents | null;
  plannedPayment: Cents | null;
  /** With the planned payment; null when nothing says so or it never ends. */
  endsAt: ReferenceMonth | null;
  /** The planned payment does not cover the interest. */
  neverEnds: boolean;
}

export interface Bills {
  /** Last month's bills and statements with no payment recorded: the projection no longer counts them. */
  previous: MonthPayables;
  current: MonthPayables;
  next: MonthPayables;
  accounts: PayingAccount[];
  installments: InstallmentPlans & { relief: InstallmentRelief | null; ranges: MonthRange[] };
  debts: GrowingDebt[];
}

/** Far enough to say when a debt ends; past it, "it never ends" is the useful answer. */
const DEBT_MONTHS = 600;

/** Months whose items can be paid here: the late ones, the current ones and the ones paid early. */
export function payableMonths(s: Snapshot, today: CivilDate): Pick<Bills, 'previous' | 'current' | 'next'> {
  const month = referenceMonthOf(today);
  return { previous: monthPayables(s, today, addMonths(month, -1)), current: monthPayables(s, today, month), next: monthPayables(s, today, addMonths(month, 1)) };
}

/** The unpaid bill to look at first: the oldest one of the month or, without any, the first of the next. */
export function nextBill(s: Snapshot, today: CivilDate): (Payable & { dueAt: CivilDate }) | null {
  const { current, next } = payableMonths(s, today);
  const isBill = (p: Payable): p is Payable & { dueAt: CivilDate } => p.kind === 'bill' && p.dueAt !== null;
  return [...current.unpaid, ...next.unpaid].find(isBill) ?? null;
}

function describeDebt(s: Snapshot, today: CivilDate, { id, description: name, rate, plannedPayment }: Snapshot['debts'][number]): GrowingDebt {
  const read = debtBalance(s, id, today);
  const balance = read.ok ? read.value : null;
  const reported = s.reportedBalances.filter((b) => b.debtId === id && b.date <= today).map((b) => b.date).sort();
  const evolution = balance === null || rate === null || plannedPayment === null ? null : debtEvolution({ balance, rate, payment: plannedPayment, months: DEBT_MONTHS });
  return {
    id, name, balance, balanceDate: reported.at(-1) ?? null, rate, plannedPayment,
    monthInterest: balance === null || rate === null ? null : applyMonthInterest(balance, rate).interest,
    // The first payment is this month's.
    endsAt: evolution?.settlesInMonth ? addMonths(referenceMonthOf(today), evolution.settlesInMonth - 1) : null,
    neverEnds: evolution !== null && evolution.settlesInMonth === null,
  };
}

/** Contas: what is due, what was paid, the installments with the relief they bring and the debts with interest. */
export function getBills(s: Snapshot, today: CivilDate): Bills {
  const installments = installmentPlans(s, today);
  return {
    ...payableMonths(s, today),
    // The day-to-day accounts first: a payment rarely leaves the reserve.
    accounts: [...s.accounts.filter((a) => a.inCash), ...s.accounts.filter((a) => !a.inCash)].map((a) => ({ id: a.id, name: a.name, balanceDate: anchorDate(s, a.id, today) })),
    installments: { ...installments, relief: installmentRelief(installments), ranges: monthRanges(installments) },
    debts: s.debts.filter((d) => d.paidOffAt === null || d.paidOffAt > today).map((d) => describeDebt(s, today, d)).filter((d) => d.balance !== 0),
  };
}
