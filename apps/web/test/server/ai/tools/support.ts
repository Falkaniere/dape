import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cents } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { goldenSchema } from '../../../../../../packages/core/test/golden/format';
import type { Tx } from '@/server/ports/db-transaction-executor';

export const TX = {} as Tx;

const golden02 = goldenSchema.parse(
  JSON.parse(readFileSync(resolve(__dirname, '../../../../../../packages/core/test/golden/synthetic/02-card-ipva-revolving.json'), 'utf8')),
);
const golden01 = goldenSchema.parse(
  JSON.parse(readFileSync(resolve(__dirname, '../../../../../../packages/core/test/golden/synthetic/01-loan-bank-slip.json'), 'utf8')),
);

export { golden01, golden02 };

/** Read-only repositories; any write attempt fails the test. */
export function readOnlyDependencies(snapshot: Snapshot, today = golden01.today) {
  const calls = { writes: 0, readings: 0 };
  const dep = {
    snapshot: {
      dataVersion: async () => 1,
      load: async () => (calls.readings++, { snapshot, dataVersion: 1 }),
    },
    preferences: {
      load: async () => ({ surplusStrategy: 'avalanche' as const, dailySpending: cents(5000), targetDate: null }),
      save: async () => {
        calls.writes++;
      },
    },
    clock: { today: () => today, now: () => new Date() },
  };
  return { dep, calls };
}
