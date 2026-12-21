import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { filesReachable } from './imports-graph';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const src = join(root, 'src');

function filesOf(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesOf(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
}

const Forbidden = [join(src, 'server/ai'), join(src, 'server/adapters/ai'), join(src, 'server/ports/client-ai.ts'), join(src, 'server/composition-chat.ts')];

describe('the manual path does not reach the AI', () => {
  it('api/registries, api/entries and api/proposals do not import (even transitively) anything from the AI', () => {
    const inputs = ['registries', 'entries', 'proposals'].flatMap((d) => filesOf(join(src, 'app/api', d)));
    expect(inputs.length).toBeGreaterThan(0);
    const reached = [...filesReachable(inputs, src)];
    expect(reached.filter((a) => Forbidden.some((p) => a === p || a.startsWith(`${p}/`)))).toEqual([]);
  });

  it('the scan really sees a transitive import (test of the scan itself)', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'graph'));
    try {
      mkdirSync(join(tmp, 'a'), { recursive: true });
      writeFileSync(join(tmp, 'a/route.ts'), "import { x } from '@/a/method';");
      writeFileSync(join(tmp, 'a/method.ts'), "export { y } from './ai';");
      writeFileSync(join(tmp, 'a/ai.ts'), 'export const y = 1;');
      const seen = [...filesReachable([join(tmp, 'a/route.ts')], tmp)].map((f) => f.split('/').pop());
      expect(seen.sort()).toEqual(['ai.ts', 'method.ts', 'route.ts']);
    } finally {
      rmSync(tmp, { recursive: true });
    }
  });
});
