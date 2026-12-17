import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { arquivosAlcancaveis } from './grafo-de-imports';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const src = join(raiz, 'src');

function arquivosDe(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    return statSync(caminho).isDirectory() ? arquivosDe(caminho) : /\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

const PROIBIDOS = [join(src, 'server/ia'), join(src, 'server/adaptadores/ia'), join(src, 'server/portas/cliente-ia.ts'), join(src, 'server/composicao-chat.ts')];

describe('o caminho manual não alcança a IA', () => {
  it('api/cadastros, api/lancamentos e api/propostas não importam (nem transitivamente) nada de IA', () => {
    const entradas = ['cadastros', 'lancamentos', 'propostas'].flatMap((d) => arquivosDe(join(src, 'app/api', d)));
    expect(entradas.length).toBeGreaterThan(0);
    const alcancados = [...arquivosAlcancaveis(entradas, src)];
    expect(alcancados.filter((a) => PROIBIDOS.some((p) => a === p || a.startsWith(`${p}/`)))).toEqual([]);
  });

  it('a varredura de fato enxerga um import transitivo (teste da própria varredura)', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'grafo-'));
    try {
      mkdirSync(join(tmp, 'a'), { recursive: true });
      writeFileSync(join(tmp, 'a/rota.ts'), "import { x } from '@/a/meio';");
      writeFileSync(join(tmp, 'a/meio.ts'), "export { y } from './ia';");
      writeFileSync(join(tmp, 'a/ia.ts'), 'export const y = 1;');
      const vistos = [...arquivosAlcancaveis([join(tmp, 'a/rota.ts')], tmp)].map((f) => f.split('/').pop());
      expect(vistos.sort()).toEqual(['ia.ts', 'meio.ts', 'rota.ts']);
    } finally {
      rmSync(tmp, { recursive: true });
    }
  });
});
