import { cents, dateCivil } from '@dape/core';
import type { Tx } from '../../ports/executor-transactional';
import type { Preferences, RepositoryPreferences } from '../../ports/repository-preferences';
import { drizzleOf } from './with-user-transaction';
import { forCents } from './converters';
import * as t from './schema';

const Default: Preferences = { strategySurplus: 'avalanche', spendingDaily: cents(0), dateTarget: null };

export class RepositoryPreferencesDrizzle implements RepositoryPreferences {
  async load(tx: Tx): Promise<Preferences> {
    const [p] = await drizzleOf(tx).select().from(t.preferences);
    if (!p) return Default;
    return { strategySurplus: p.strategySurplus, spendingDaily: forCents(p.spendingDailyCents), dateTarget: p.dateTarget === null ? null : dateCivil(p.dateTarget) };
  }

  async save(tx: Tx, a: Partial<Preferences>): Promise<void> {
    const set: Record<string, unknown> = {};
    if (a.strategySurplus !== undefined) set['strategySurplus'] = a.strategySurplus;
    if (a.spendingDaily !== undefined) set['spendingDailyCents'] = BigInt(a.spendingDaily);
    if (a.dateTarget !== undefined) set['dateTarget'] = a.dateTarget;
    if (Object.keys(set).length === 0) return;
    await drizzleOf(tx).update(t.preferences).set(set as never);
  }
}
