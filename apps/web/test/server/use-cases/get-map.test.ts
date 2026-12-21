import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cents, period } from '@dape/core';
import { schemaGolden } from '../../../../../packages/core/test/golden/format';
import { getMap } from '@/server/use-cases/get-map';
import type { MapDependencies } from '@/server/use-cases/get-map';
import type { Tx } from '@/server/ports/executor-transactional';

const golden = schemaGolden.parse(JSON.parse(readFileSync(resolve(__dirname, '../../../../../packages/core/test/golden/synthetic/01-loan-slip.json'), 'utf8')));

function build(version = 1, prefs = { strategySurplus: 'avalanche' as const, spendingDaily: cents(5000), dateTarget: null as never }) {
  const calls = { load: 0 };
  const dep: MapDependencies = {
    snapshot: {
      versionData: async () => version,
      load: async () => (calls.load++, { snapshot: golden.snapshot, versionData: version }),
    },
    preferences: { load: async () => prefs, save: async () => undefined },
    clock: { today: () => golden.today, now: () => new Date() },
  };
  return { dep, calls };
}
const query = (about = {}) => ({ mode: 'spending' as const, spendingDaily: null, target: null, ifNoneMatch: null, ...about });
const TX = {} as Tx;

describe('getMap', () => {
  it('spending mode: projects with the preferences\' spending and returns golden 01\'s exit month', async () => {
    const r = await getMap(build().dep, TX, query());
    expect(r.type).toBe('ok');
    if (r.type !== 'ok') return;
    expect(r.body.projection).toMatchObject({ type: 'complete', exitMonth: '2027-02' });
    expect(r.body.spendingDaily).toBe(5000);
    expect(r.etag).toMatch(/^W\/"1-[0-9a-f]{16}"$/);
  });

  it('same version and same parameters → 304 without loading the snapshot or running the core', async () => {
    const m = build();
    const first = await getMap(m.dep, TX, query());
    expect(m.calls.load).toBe(1);
    const second = await getMap(m.dep, TX, query({ ifNoneMatch: first.etag }));
    expect(second).toEqual({ type: 'not_modified', etag: first.etag });
    expect(m.calls.load).toBe(1);
  });

  it('a new version or a new parameter → new ETag and 200', async () => {
    const a = await getMap(build(1).dep, TX, query());
    const newVersion = await getMap(build(2).dep, TX, query({ ifNoneMatch: a.etag }));
    expect(newVersion.type).toBe('ok');
    expect(newVersion.etag).not.toBe(a.etag);
    const otherSpending = await getMap(build(1).dep, TX, query({ spendingDaily: cents(1000), ifNoneMatch: a.etag }));
    expect(otherSpending.type).toBe('ok');
    expect(otherSpending.etag).not.toBe(a.etag);
  });

  it('date mode with target 2027-02 returns the spending of spendingDailyForDate (5440)', async () => {
    const r = await getMap(build().dep, TX, query({ mode: 'date', target: period('2027-02') }));
    if (r.type !== 'ok') throw new Error('esperava ok');
    expect(r.body).toMatchObject({ spendingDaily: 5440, targetImpossible: false });
    expect(r.body.projection).toMatchObject({ type: 'complete', exitMonth: '2027-02' });
  });

  it('an impossible target is flagged, without a false date', async () => {
    const r = await getMap(build().dep, TX, query({ mode: 'date', target: period('2026-12') }));
    if (r.type !== 'ok') throw new Error('esperava ok');
    expect(r.body).toMatchObject({ targetImpossible: true, spendingDaily: null });
  });

  it('incomplete data → 200 with the pending items (the UI asks)', async () => {
    const m = build();
    const empty = { ...golden.snapshot, balancesProvided: [] };
    m.dep.snapshot.load = async () => ({ snapshot: empty, versionData: 1 });
    const r = await getMap(m.dep, TX, query());
    if (r.type !== 'ok') throw new Error('esperava ok');
    expect(r.body.projection).toMatchObject({ type: 'incomplete', pendings: [{ type: 'account_without_balance' }] });
  });
});
