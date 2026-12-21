import { createHash } from 'node:crypto';
import { cents, dailySpendingForDate, project } from '@dape/core';
import type { Cents, ReferenceMonth, CivilDate, Projection } from '@dape/core';
import type { Tx } from '../ports/db-transaction-executor';
import type { Clock } from '../ports/clock';
import type { PreferencesRepository } from '../ports/preferences-repository';
import type { SnapshotRepository } from '../ports/snapshot-repository';

export interface MapDependencies {
  snapshot: SnapshotRepository;
  preferences: PreferencesRepository;
  clock: Clock;
}

export interface MapQuery {
  /** Mode A (`spending`): daily spending → exit month. Mode B (`date`): target month → daily spending. */
  mode: 'spending' | 'date';
  dailySpending: Cents | null;
  target: ReferenceMonth | null;
  ifNoneMatch: string | null;
}

export type MapResponse =
  | { type: 'not_modified'; etag: string }
  | { type: 'ok'; etag: string; body: MapBody };

export type MapBody = {
  mode: 'spending' | 'date';
  dailySpending: Cents | null;
  target: ReferenceMonth | null;
  impossibleTarget: boolean;
  surplusStrategy: 'avalanche' | 'manual_order';
  today: CivilDate;
  projection: Projection;
};

function etagOf(version: number, parameters: unknown): string {
  const hash = createHash('sha256').update(JSON.stringify(parameters)).digest('hex').slice(0, 16);
  return `W/"${version}-${hash}"`;
}

/**
 * `ETag = W/"<data_version>-<params hash>"`. If `If-None-Match` matches, answers "not modified" WITHOUT loading
 * the snapshot or running the core. The parameters include preferences and "today", which also change the result.
 * Nothing of the projection is written.
 */
export async function getMap(dep: MapDependencies, tx: Tx, c: MapQuery): Promise<MapResponse> {
  const today = dep.clock.today();
  const prefs = await dep.preferences.load(tx);
  const spending = c.dailySpending ?? prefs.dailySpending;
  const target = c.target ?? (prefs.targetDate === null ? null : (prefs.targetDate.slice(0, 7) as ReferenceMonth));
  const version = await dep.snapshot.dataVersion(tx);
  const etag = etagOf(version, { mode: c.mode, spending, target, strategy: prefs.surplusStrategy, today });
  if (c.ifNoneMatch === etag) return { type: 'not_modified', etag };

  const { snapshot } = await dep.snapshot.load(tx);
  const base = { surplusStrategy: prefs.surplusStrategy };
  let usedSpending: Cents | null = spending;
  let impossibleTarget = false;
  if (c.mode === 'date' && target !== null) {
    const r = dailySpendingForDate(snapshot, today, target, base);
    if (r.ok) {
      usedSpending = r.value;
      impossibleTarget = r.value === null;
    }
  }
  const projection = project(snapshot, today, { ...base, dailySpending: usedSpending ?? cents(0) });
  return {
    type: 'ok', etag,
    body: { mode: c.mode, dailySpending: usedSpending, target, impossibleTarget, surplusStrategy: prefs.surplusStrategy, today, projection },
  };
}
