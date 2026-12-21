import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cents } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { schemaGolden } from '../../../../../../packages/core/test/golden/format';
import type { Tx } from '@/server/ports/executor-transactional';

export const TX = {} as Tx;

const golden02 = schemaGolden.parse(
  JSON.parse(readFileSync(resolve(__dirname, '../../../../../../packages/core/test/golden/synthetic/02-card-ipva-revolving.json'), 'utf8')),
);
const golden01 = schemaGolden.parse(
  JSON.parse(readFileSync(resolve(__dirname, '../../../../../../packages/core/test/golden/synthetic/01-loan-slip.json'), 'utf8')),
);

export { golden01, golden02 };

/** Read-only repositories; any write attempt fails the test. */
export function dependenciesOnlyReading(snapshot: Snapshot, today = golden01.today) {
  const calls = { writes: 0, readings: 0 };
  const dep = {
    snapshot: {
      versionData: async () => 1,
      load: async () => (calls.readings++, { snapshot, versionData: 1 }),
    },
    preferences: {
      load: async () => ({ strategySurplus: 'avalanche' as const, spendingDaily: cents(5000), dateTarget: null }),
      save: async () => {
        calls.writes++;
      },
    },
    clock: { today: () => today, now: () => new Date() },
  };
  return { dep, calls };
}
