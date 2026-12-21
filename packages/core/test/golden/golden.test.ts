import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { project } from '../../src/projection/project';
import type { Step } from '../../src/projection/project';
import { schemaGolden } from './format';
import type { Golden } from './format';

const here = dirname(fileURLToPath(import.meta.url));
const folders = [join(here, 'synthetic'), resolve(here, '../../../../golden-real')];

function filesGolden(): { name: string; path: string }[] {
  return folders
    .filter((p) => existsSync(p))
    .flatMap((p) => readdirSync(p).filter((f) => f.endsWith('.json')).sort().map((f) => ({ name: f, path: join(p, f) })));
}

export function parseGolden(path: string): Golden {
  return schemaGolden.parse(JSON.parse(readFileSync(path, 'utf8')));
}

const Fields: readonly (keyof Step)[] = [
  'cashEndMonth', 'positionEndMonth', 'inputs', 'commitments', 'invoicesPaid', 'paymentsDebt', 'interestDebt', 'spendingDailyTotal', 'surplus',
];

describe('goldens', () => {
  const files = filesGolden();

  it('there are at least the two synthetic goldens', () => {
    expect(files.filter((a) => a.path.includes('synthetic')).map((a) => a.name)).toEqual([
      '01-loan-slip.json',
      '02-card-ipva-revolving.json',
    ]);
  });

  it.each(files.map((a) => [a.name, a.path] as const))('%s matches the expected, field by field', (name, path) => {
    const g = parseGolden(path);
    const horizon = Math.max(24, g.expected.steps.length + 12);
    const p = project(g.snapshot, g.today, { ...g.parameters, horizonMonths: horizon });
    if (p.type !== 'complete') throw new Error(`golden incompleto: ${JSON.stringify(p.pendings)}`);
    if (g.expected.exitMonth !== undefined) expect(p.exitMonth).toBe(g.expected.exitMonth);
    for (const expected of g.expected.steps) {
      const real = p.steps.find((d) => d.period === expected.period);
      expect(real, `degrau ${expected.period}`).toBeDefined();
      for (const field of Fields) {
        const value = expected[field as keyof typeof expected];
        if (typeof value === 'number') expect(real?.[field], `${expected.period}.${field}`).toBe(value);
      }
    }
  });
});
