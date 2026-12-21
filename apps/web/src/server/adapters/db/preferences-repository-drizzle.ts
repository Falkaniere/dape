import { cents, civilDate } from '@dape/core';
import type { Tx } from '../../ports/db-transaction-executor';
import type { Preferences, PreferencesRepository } from '../../ports/preferences-repository';
import { drizzleOf } from './with-user-db-transaction';
import { toCents } from './converters';
import * as t from './schema';

const DEFAULT: Preferences = { surplusStrategy: 'avalanche', dailySpending: cents(0), targetDate: null };

export class PreferencesRepositoryDrizzle implements PreferencesRepository {
  async load(tx: Tx): Promise<Preferences> {
    const [p] = await drizzleOf(tx).select().from(t.preferences);
    if (!p) return DEFAULT;
    return { surplusStrategy: p.surplusStrategy, dailySpending: toCents(p.dailySpendingCents), targetDate: p.targetDate === null ? null : civilDate(p.targetDate) };
  }

  async save(tx: Tx, a: Partial<Preferences>): Promise<void> {
    const set: Record<string, unknown> = {};
    if (a.surplusStrategy !== undefined) set['surplusStrategy'] = a.surplusStrategy;
    if (a.dailySpending !== undefined) set['dailySpendingCents'] = BigInt(a.dailySpending);
    if (a.targetDate !== undefined) set['targetDate'] = a.targetDate;
    if (Object.keys(set).length === 0) return;
    await drizzleOf(tx).update(t.preferences).set(set as never);
  }
}
