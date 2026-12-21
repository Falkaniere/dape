import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const IMPORT = /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
const EXTENSIONS = ['.ts', '.tsx', '/index.ts', '/index.tsx'];

function resolveImport(source: string, target: string, src: string): string | null {
  const base = target.startsWith('@/') ? join(src, target.slice(2)) : target.startsWith('.') ? resolve(dirname(source), target) : null;
  if (base === null) return null;
  for (const ext of ['', ...EXTENSIONS]) {
    const candidate = base + ext;
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/** All reachable files in `src`, via relative or `@/` imports, from the entry files. */
export function reachableFiles(inflows: readonly string[], src: string): Set<string> {
  const seen = new Set<string>();
  const stack = [...inflows];
  while (stack.length > 0) {
    const file = stack.pop() as string;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const m of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const target = resolveImport(file, (m[1] ?? m[2]) as string, src);
      if (target !== null) stack.push(target);
    }
  }
  return seen;
}
