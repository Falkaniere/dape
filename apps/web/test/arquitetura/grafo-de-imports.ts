import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const IMPORT = /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
const EXTENSOES = ['.ts', '.tsx', '/index.ts', '/index.tsx'];

function resolver(origem: string, alvo: string, src: string): string | null {
  const base = alvo.startsWith('@/') ? join(src, alvo.slice(2)) : alvo.startsWith('.') ? resolve(dirname(origem), alvo) : null;
  if (base === null) return null;
  for (const ext of ['', ...EXTENSOES]) {
    const candidato = base + ext;
    if (existsSync(candidato) && statSync(candidato).isFile()) return candidato;
  }
  return null;
}

/** Todos os arquivos de `src` alcançáveis, por imports relativos ou `@/`, a partir dos arquivos de entrada. */
export function arquivosAlcancaveis(entradas: readonly string[], src: string): Set<string> {
  const vistos = new Set<string>();
  const pilha = [...entradas];
  while (pilha.length > 0) {
    const arquivo = pilha.pop() as string;
    if (vistos.has(arquivo)) continue;
    vistos.add(arquivo);
    for (const m of readFileSync(arquivo, 'utf8').matchAll(IMPORT)) {
      const alvo = resolver(arquivo, (m[1] ?? m[2]) as string, src);
      if (alvo !== null) pilha.push(alvo);
    }
  }
  return vistos;
}
