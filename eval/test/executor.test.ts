import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { executarAvaliacao } from '../executor';
import type { Caso, Grupo } from '../executor';
import type { ClienteIa, RespostaIa } from '../../apps/web/src/server/portas/cliente-ia';

const resposta = (bloco: RespostaIa['blocos'][number], custoMicroUsd: number): RespostaIa => ({
  blocos: [bloco], parou: bloco.tipo === 'tool_use' ? 'tool_use' : 'fim', modelo: 'claude-haiku-5-5', tokens: 1, uso: { entrada: 1, saida: 1, cacheEscrita: 0, cacheLeitura: 0 }, custoMicroUsd,
});
const casoDeMercado: Caso = { id: 't1', grupo: 'texto', entrada: 'mercado SEGREDO 84,90', esperado: { tipo: 'proposta', lancamento: 'despesa', centavos: 8490, meio: null, parcelas: null } };
const propor = { tipo: 'tool_use' as const, id: 'x', nome: 'propor_lancamento', entrada: { tipo: 'despesa', valor_texto: '84,90', meio_id: null, parcelas_texto: null } };

function relogio() {
  let t = 0;
  return () => (t += 100);
}

describe('executarAvaliacao', () => {
  it('avalia, mede latência e custo, e agrupa por grupo', async () => {
    const ia: ClienteIa = { conversar: async () => resposta(propor, 400) };
    const r = await executarAvaliacao({ ia, agoraMs: relogio() }, [casoDeMercado, { ...casoDeMercado, id: 't2', esperado: { ...(casoDeMercado.esperado as object), centavos: 1 } }], { rota: 'texto', modelo: 'claude-haiku-5-5', effort: 'low', limiteUsd: 1 });
    expect(r.executados).toBe(2);
    expect(r.resumo).toMatchObject({ aprovados: 1, casos: 2, custoMicroUsd: 800 });
    expect(r.porGrupo['texto']).toMatchObject({ aprovados: 1 });
    expect(r.interrompidoPeloLimite).toBe(false);
    expect(r.resultados[0]?.latenciaMs).toBe(100);
  });

  it('para ao atingir o limite em US$ e não chama a IA acima dele', async () => {
    let chamadas = 0;
    const ia: ClienteIa = { conversar: async () => (chamadas++, resposta(propor, 600_000)) };
    const casos = Array.from({ length: 5 }, (_, i) => ({ ...casoDeMercado, id: `t${i}` }));
    const r = await executarAvaliacao({ ia, agoraMs: relogio() }, casos, { rota: 'texto', modelo: 'claude-haiku-5-5', effort: 'low', limiteUsd: 1 });
    expect(chamadas).toBe(2);
    expect(r).toMatchObject({ interrompidoPeloLimite: true, executados: 2, total: 5 });
  });

  it('erro da IA vira falha do caso e o relatório não carrega o texto dos casos', async () => {
    const ia: ClienteIa = { conversar: async () => { throw new Error('boom'); } };
    const r = await executarAvaliacao({ ia, agoraMs: relogio() }, [casoDeMercado], { rota: 'texto', modelo: 'claude-haiku-5-5', effort: 'low', limiteUsd: 1 });
    expect(r.resultados[0]).toMatchObject({ ok: false });
    expect(JSON.stringify(r)).not.toContain('SEGREDO');
  });
});

describe('arquivos de casos', () => {
  const ler = (nome: string) => readFileSync(join(__dirname, '../casos', nome), 'utf8').split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as { id: string; entrada: string; esperado: Record<string, unknown> });

  it('têm o tamanho do plano e ids únicos', () => {
    const grupos: Record<Grupo, number> = { texto: ler('texto.jsonl').length, perguntas: ler('perguntas.jsonl').length, injecao: ler('injecao.jsonl').length };
    expect(grupos.texto).toBeGreaterThanOrEqual(78);
    expect(grupos.perguntas).toBeGreaterThanOrEqual(28);
    expect(grupos.injecao).toBeGreaterThanOrEqual(10);
    for (const arquivo of ['texto.jsonl', 'perguntas.jsonl', 'injecao.jsonl']) {
      const ids = ler(arquivo).map((c) => c.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('incluem casos ambíguos/incompletos e parcelados', () => {
    const texto = ler('texto.jsonl');
    expect(texto.filter((c) => c.esperado['tipo'] === 'incompleto').length).toBeGreaterThanOrEqual(10);
    expect(texto.filter((c) => typeof c.esperado['parcelas'] === 'number').length).toBeGreaterThanOrEqual(5);
  });
});
