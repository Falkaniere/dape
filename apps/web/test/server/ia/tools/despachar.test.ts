import { describe, expect, it } from 'vitest';
import { despacharTool } from '@/server/ia/tools/despachar';
import { TX, dependenciasSomenteLeitura, golden01 } from './apoio';

describe('despacharTool', () => {
  const { dep: mapa } = dependenciasSomenteLeitura(golden01.snapshot, golden01.hoje);
  const dep = { mapa, propostas: { repo: { inserir: async () => undefined }, snapshot: mapa.snapshot, relogio: mapa.relogio, ids: () => 'p1' } };

  it('roteia pelo nome', async () => {
    const r = await despacharTool(dep, TX, 'listar_contas', { tipo: 'contas' });
    expect(r.erro).toBe(false);
    expect(JSON.parse(r.conteudo)).toHaveProperty('contas');
  });

  it('nome desconhecido vira erro com instrução, sem exceção', async () => {
    const r = await despacharTool(dep, TX, 'apagar_tudo', {});
    expect(r.erro).toBe(true);
    expect(r.conteudo).toContain('propor_lancamento');
  });
});
