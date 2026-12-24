import { cents, civilDate, nationalBankHolidays, cashMovements, project, accountBalance } from '@dape/core';
import type { Cents, CivilDate, Snapshot } from '@dape/core';

export const NO_RECOMMENDATION_TEXT = 'O app acompanha o que você tem e quanto rendeu. Ele não indica onde investir.';

export interface MoneyAccount {
  id: string;
  name: string;
  type: string;
  balance: Cents | null;
  inCash: boolean;
}
export interface ReserveGoal {
  months: 1 | 2 | 3;
  amount: Cents;
  reached: boolean;
}
export interface Reserve {
  accounts: MoneyAccount[];
  reserveTotal: Cents;
  /** Same total to state on the screen: null when a reserve account has no reported balance. */
  knownReserve: Cents | null;
  /** The reserve counts toward position and NOT toward cash. */
  reserveEffect: { inPosition: Cents; inCash: Cents };
  currentPosition: Cents | null;
  currentCash: Cents | null;
  goals: ReserveGoal[];
  coveredMonths: number;
}

/** Reserve screen: "first the floor, then the reserve". Every number comes from the core. */
export function getReserve(s: Snapshot, today: CivilDate): Reserve {
  const movements = cashMovements(s, civilDate('0001-01-01'), civilDate('9999-12-31'), nationalBankHolidays);
  const accounts = s.accounts.map((c): MoneyAccount => {
    const balance = accountBalance(s, c.id, today, movements);
    return { id: c.id, name: c.name, type: c.type, balance: balance.ok ? balance.value : null, inCash: c.inCash };
  });
  const reserveAccounts = accounts.filter((c) => c.type === 'reserve');
  const reserveTotal = cents(reserveAccounts.reduce((t, c) => t + (c.balance ?? 0), 0));
  const knownReserve = reserveAccounts.some((c) => c.balance === null) ? null : reserveTotal;

  const parameters = { dailySpending: cents(0), surplusStrategy: 'avalanche' as const, horizonMonths: 1 };
  const projection = project(s, today, parameters);
  const first = projection.type === 'complete' ? projection.steps[0] : undefined;

  const monthlyCost = s.bills.filter((c) => c.recurrence === 'monthly').reduce((t, c) => t + c.amount, 0);
  const goals: ReserveGoal[] = monthlyCost === 0 ? [] : ([1, 2, 3] as const).map((months) => ({
    months, amount: cents(monthlyCost * months), reached: reserveTotal >= monthlyCost * months,
  }));

  return {
    accounts, reserveTotal, knownReserve,
    reserveEffect: { inPosition: reserveTotal, inCash: cents(0) },
    currentPosition: first?.monthEndPosition ?? null,
    currentCash: first?.monthEndCash ?? null,
    goals,
    coveredMonths: monthlyCost === 0 ? 0 : Math.floor(reserveTotal / monthlyCost),
  };
}
