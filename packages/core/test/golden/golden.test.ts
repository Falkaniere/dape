import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { project } from '../../src/projection/project';
import type { Step } from '../../src/projection/project';
import { goldenSchema } from './format';
import type { Golden } from './format';

const here = dirname(fileURLToPath(import.meta.url));
const folders = [join(here, 'synthetic'), resolve(here, '../../../../real-goldens')];

function filesGolden(): { name: string; path: string }[] {
  return folders
    .filter((p) => existsSync(p))
    .flatMap((p) => readdirSync(p).filter((f) => f.endsWith('.json')).sort().map((f) => ({ name: f, path: join(p, f) })));
}

export function readGolden(path: string): Golden {
  return goldenSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
}

const FIELDS: readonly (keyof Step)[] = [
  'monthEndCash', 'monthEndPosition', 'inflows', 'bills', 'paidStatements', 'debtPayments', 'debtInterest', 'totalDailySpending', 'surplus',
];

describe('goldens', () => {
  const files = filesGolden();

  it('there are at least the two synthetic goldens', () => {
    expect(files.filter((a) => a.path.includes('synthetic')).map((a) => a.name)).toEqual([
      '01-loan-bank-slip.json',
      '02-card-ipva-revolving.json',
    ]);
  });

  it.each(files.map((a) => [a.name, a.path] as const))('%s bate com o esperado, campo a campo', (_name, path) => {
    const g = readGolden(path);
    const horizon = Math.max(24, g.expected.steps.length + 12);
    const p = project(g.snapshot, g.today, { ...g.parameters, horizonMonths: horizon });
    if (p.type !== 'complete') throw new Error(`golden incomplete: ${JSON.stringify(p.pendingItems)}`);
    if (g.expected.exitMonth !== undefined) expect(p.exitMonth).toBe(g.expected.exitMonth);
    for (const expected of g.expected.steps) {
      const real = p.steps.find((d) => d.referenceMonth === expected.referenceMonth);
      expect(real, `degrau ${expected.referenceMonth}`).toBeDefined();
      for (const field of FIELDS) {
        const amount = expected[field as keyof typeof expected];
        if (typeof amount === 'number') expect(real?.[field], `${expected.referenceMonth}.${field}`).toBe(amount);
      }
    }
  });
});
