import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projetar } from '../../src/projecao/projetar.js';
import type { Degrau } from '../../src/projecao/projetar.js';
import { esquemaGolden } from './formato.js';
import type { Golden } from './formato.js';

const aqui = dirname(fileURLToPath(import.meta.url));
const pastas = [join(aqui, 'sinteticos'), resolve(aqui, '../../../../golden-reais')];

function arquivosGolden(): { nome: string; caminho: string }[] {
  return pastas
    .filter((p) => existsSync(p))
    .flatMap((p) => readdirSync(p).filter((f) => f.endsWith('.json')).sort().map((f) => ({ nome: f, caminho: join(p, f) })));
}

export function lerGolden(caminho: string): Golden {
  return esquemaGolden.parse(JSON.parse(readFileSync(caminho, 'utf8')));
}

const CAMPOS: readonly (keyof Degrau)[] = [
  'caixaFimMes', 'posicaoFimMes', 'entradas', 'compromissos', 'faturasPagas', 'pagamentosDivida', 'jurosDivida', 'gastoDiarioTotal', 'sobra',
];

describe('goldens', () => {
  const arquivos = arquivosGolden();

  it('há pelo menos os dois goldens sintéticos', () => {
    expect(arquivos.filter((a) => a.caminho.includes('sinteticos')).map((a) => a.nome)).toEqual([
      '01-emprestimo-boleto.json',
      '02-cartao-ipva-rotativo.json',
    ]);
  });

  it.each(arquivos.map((a) => [a.nome, a.caminho] as const))('%s bate com o esperado, campo a campo', (_nome, caminho) => {
    const g = lerGolden(caminho);
    const horizonte = Math.max(24, g.esperado.degraus.length + 12);
    const p = projetar(g.snapshot, g.hoje, { ...g.parametros, horizonteMeses: horizonte });
    if (p.tipo !== 'completa') throw new Error(`golden incompleto: ${JSON.stringify(p.pendencias)}`);
    if (g.esperado.mesSaida !== undefined) expect(p.mesSaida).toBe(g.esperado.mesSaida);
    for (const esperado of g.esperado.degraus) {
      const real = p.degraus.find((d) => d.competencia === esperado.competencia);
      expect(real, `degrau ${esperado.competencia}`).toBeDefined();
      for (const campo of CAMPOS) {
        const valor = esperado[campo as keyof typeof esperado];
        if (typeof valor === 'number') expect(real?.[campo], `${esperado.competencia}.${campo}`).toBe(valor);
      }
    }
  });
});
