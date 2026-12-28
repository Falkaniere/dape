import { add, cashToday, cents, monthPayables, referenceMonthOf } from '@dape/core';
import type { Cents, CivilDate, ReferenceMonth, Snapshot } from '@dape/core';
import { getOutlook } from './get-outlook';
import { describeAccount, getReserve } from './get-reserve';
import type { MoneyAccount, Reserve } from './get-reserve';

export interface MonthEnd {
  referenceMonth: ReferenceMonth;
  balance: Cents;
  /** What is left to pay, when that alone takes today's balance to `balance`. */
  after: string[] | null;
  /** Spending that has not happened yet, on the card or not, already taken from `balance`. */
  estimate: Cents;
}

export interface Money {
  /** Today, in the accounts of the daily balance; null while one of them has no reported balance. */
  balance: Cents | null;
  monthEnd: MonthEnd | null;
  /** All but the reserve. */
  accounts: MoneyAccount[];
  reserve: Reserve;
}

function monthEndOf(s: Snapshot, today: CivilDate, balance: Cents | null): MonthEnd | null {
  const outlook = getOutlook(s, today);
  const step = outlook.type === 'complete' ? outlook.steps[0] : undefined;
  if (step === undefined || balance === null) return null;
  const { unpaid } = monthPayables(s, today, referenceMonthOf(today));
  const explained = cents(balance - add(...unpaid.map((p) => p.amount))) === step.endBalance;
  return { referenceMonth: step.referenceMonth, balance: step.endBalance, after: explained ? unpaid.map((p) => (p.kind === 'statement' ? `Fatura ${p.name}` : p.name)) : null, estimate: add(step.parts.accountEstimate, step.parts.cardEstimate) };
}

/** Seu dinheiro: what there is, how the month ends and the reserve, which never enters the sums. Every number comes from the core. */
export function getMoney(s: Snapshot, today: CivilDate): Money {
  const balance = cashToday(s, today);
  return {
    balance,
    monthEnd: monthEndOf(s, today, balance),
    accounts: s.accounts.filter((a) => a.type !== 'reserve').map((a) => describeAccount(s, today, a)),
    reserve: getReserve(s, today),
  };
}
