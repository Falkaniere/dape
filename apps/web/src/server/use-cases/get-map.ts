import { createHash } from 'node:crypto';
import { cents, spendingDailyForDate, project } from '@dape/core';
import type { Cents, Period, DateCivil, Projection } from '@dape/core';
import type { Tx } from '../ports/executor-transactional';
import type { Clock } from '../ports/clock';
import type { RepositoryPreferences } from '../ports/repository-preferences';
import type { RepositorySnapshot } from '../ports/repository-snapshot';

export interface MapDependencies {
  snapshot: RepositorySnapshot;
  preferences: RepositoryPreferences;
  clock: Clock;
}

export interface MapQuery {
  /** Mode A (`spending`): daily spending → exit month. Mode B (`date`): target month → daily spending. */
  mode: 'spending' | 'date';
  spendingDaily: Cents | null;
  target: Period | null;
  ifNoneMatch: string | null;
}

export type MapResponse =
  | { type: 'not_modified'; etag: string }
  | { type: 'ok'; etag: string; body: MapBody };

export type MapBody = {
  mode: 'spending' | 'date';
  spendingDaily: Cents | null;
  target: Period | null;
  targetImpossible: boolean;
  strategySurplus: 'avalanche' | 'manual_order';
  today: DateCivil;
  projection: Projection;
};

function etagOf(version: number, parameters: unknown): string {
  const hash = createHash('sha256').update(JSON.stringify(parameters)).digest('hex').slice(0, 16);
  return `W/"${version}-${hash}"`;
}

/**
 * `ETag = W/"<version_data>-<hash of the parameters>"`. If `If-None-Match` matches, answers "not modified" WITHOUT loading
 * the snapshot or running the core. The parameters include preferences and "today", which also change the result.
 * Nothing from the projection is written.
 */
export async function getMap(dep: MapDependencies, tx: Tx, c: MapQuery): Promise<MapResponse> {
  const today = dep.clock.today();
  const prefs = await dep.preferences.load(tx);
  const spending = c.spendingDaily ?? prefs.spendingDaily;
  const target = c.target ?? (prefs.dateTarget === null ? null : (prefs.dateTarget.slice(0, 7) as Period));
  const version = await dep.snapshot.versionData(tx);
  const etag = etagOf(version, { mode: c.mode, spending, target, strategy: prefs.strategySurplus, today });
  if (c.ifNoneMatch === etag) return { type: 'not_modified', etag };

  const { snapshot } = await dep.snapshot.load(tx);
  const base = { strategySurplus: prefs.strategySurplus };
  let spendingUsed: Cents | null = spending;
  let targetImpossible = false;
  if (c.mode === 'date' && target !== null) {
    const r = spendingDailyForDate(snapshot, today, target, base);
    if (r.ok) {
      spendingUsed = r.value;
      targetImpossible = r.value === null;
    }
  }
  const projection = project(snapshot, today, { ...base, spendingDaily: spendingUsed ?? cents(0) });
  return {
    type: 'ok', etag,
    body: { mode: c.mode, spendingDaily: spendingUsed, target, targetImpossible, strategySurplus: prefs.strategySurplus, today, projection },
  };
}
