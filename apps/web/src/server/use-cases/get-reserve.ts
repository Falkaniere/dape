import { cents, dateCivil, holidaysBankingNational, cashMovements, project, accountBalance } from '@dape/core';
import type { Cents, DateCivil, Snapshot } from '@dape/core';

export const NOT_RECOMMENDATION_TEXT = 'O app acompanha o que você tem e quanto rendeu. Ele não indica onde investir.';

export interface MoneyAccount {
  id: string;
  name: string;
  type: string;
  balance: Cents | null;
  entersInCash: boolean;
}
export interface ReserveMeta {
  months: 1 | 2 | 3;
  value: Cents;
  reached: boolean;
}
export interface Reserve {
  accounts: MoneyAccount[];
  reserveTotal: Cents;
  /** The reserve counts toward the position and NOT toward cash. */
  reserveEffect: { inPosition: Cents; inCash: Cents };
  positionCurrent: Cents | null;
  cashCurrent: Cents | null;
  goals: ReserveMeta[];
  monthsCovered: number;
}

/** Reserve screen: "first the floor, then the reserve". Every number comes from the core. */
export function getReserve(s: Snapshot, today: DateCivil): Reserve {
  const movements = cashMovements(s, dateCivil('0001-01-01'), dateCivil('9999-12-31'), holidaysBankingNational);
  const accounts = s.accounts.map((c): MoneyAccount => {
    const balance = accountBalance(s, c.id, today, movements);
    return { id: c.id, name: c.name, type: c.type, balance: balance.ok ? balance.value : null, entersInCash: c.entersInCash };
  });
  const reserveTotal = cents(accounts.filter((c) => c.type === 'reserve').reduce((t, c) => t + (c.balance ?? 0), 0));

  const parameters = { spendingDaily: cents(0), strategySurplus: 'avalanche' as const, horizonMonths: 1 };
  const projection = project(s, today, parameters);
  const first = projection.type === 'complete' ? projection.steps[0] : undefined;

  const costMonthly = s.commitments.filter((c) => c.recurrence === 'monthly').reduce((t, c) => t + c.value, 0);
  const goals: ReserveMeta[] = costMonthly === 0 ? [] : ([1, 2, 3] as const).map((months) => ({
    months, value: cents(costMonthly * months), reached: reserveTotal >= costMonthly * months,
  }));

  return {
    accounts, reserveTotal,
    reserveEffect: { inPosition: reserveTotal, inCash: cents(0) },
    positionCurrent: first?.positionEndMonth ?? null,
    cashCurrent: first?.cashEndMonth ?? null,
    goals,
    monthsCovered: costMonthly === 0 ? 0 : Math.floor(reserveTotal / costMonthly),
  };
}
