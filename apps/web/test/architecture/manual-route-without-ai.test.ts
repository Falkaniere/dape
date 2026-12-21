import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reachableFiles } from './import-graph';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const src = join(root, 'src');

function filesOf(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesOf(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
}

const FORBIDDEN = [join(src, 'server/ia'), join(src, 'server/adapters/ai'), join(src, 'server/ports/ai-client.ts'), join(src, 'server/composicao-chat.ts')];

describe('the manual path does not reach the AI', () => {
  it('api/registry, api/transactions and api/proposals import nothing AI-related (not even transitively)', () => {
    const inflows = ['registry', 'transactions', 'proposals'].flatMap((d) => filesOf(join(src, 'app/api', d)));
    expect(inflows.length).toBeGreaterThan(0);
    const reached = [...reachableFiles(inflows, src)];
    expect(reached.filter((a) => FORBIDDEN.some((p) => a === p || a.startsWith(`${p}/`)))).toEqual([]);
  });

  it('the scan does see a transitive import (test of the scan itself)', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'grafo-'));
    try {
      mkdirSync(join(tmp, 'a'), { recursive: true });
      writeFileSync(join(tmp, 'a/route.ts'), "import { x } from '@/a/middle';");
      writeFileSync(join(tmp, 'a/middle.ts'), "export { y } from './ai';");
      writeFileSync(join(tmp, 'a/ai.ts'), 'export const y = 1;');
      const seen = [...reachableFiles([join(tmp, 'a/route.ts')], tmp)].map((f) => f.split('/').pop());
      expect(seen.sort()).toEqual(['ai.ts', 'middle.ts', 'route.ts']);
    } finally {
      rmSync(tmp, { recursive: true });
    }
  });
});
