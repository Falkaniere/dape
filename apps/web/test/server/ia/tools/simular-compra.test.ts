import { describe, expect, it } from 'vitest';
import { simularCompra } from '@/server/ia/tools/simular-compra';
import { TX, dependenciasSomenteLeitura, golden02 } from './apoio';

const entrada = (sobre: Record<string, unknown> = {}) => ({
  valor_texto: '1.200', parcelas_texto: '6x', juros_texto: null, meio_id: 'cart', data_texto: null, ...sobre,
});

describe('simular_compra', () => {
  it('compara antes e depois e NÃO grava nada (repositório espião sem escrita)', async () => {
    const { dep, chamadas } = dependenciasSomenteLeitura(golden02.snapshot, golden02.hoje);
    const r = await simularCompra(dep, TX, entrada());
    expect(r.erro).toBe(false);
    const corpo = JSON.parse(r.conteudo) as { resumo: string; faltando: unknown[] };
    expect(corpo.faltando).toEqual([]);
    expect(corpo.resumo).toMatch(/Hoje|Com essa compra/);
    expect(chamadas.escritas).toBe(0);
    expect(chamadas.leituras).toBe(1);
  });

  it('valor ilegível lista o que falta em vez de chutar', async () => {
    const { dep } = dependenciasSomenteLeitura(golden02.snapshot, golden02.hoje);
    const corpo = JSON.parse((await simularCompra(dep, TX, entrada({ valor_texto: 'uns mil' }))).conteudo) as { faltando: { campo: string }[] };
    expect(corpo.faltando.map((f) => f.campo)).toContain('valor_texto');
  });

  it('id inexistente e id de outro usuário dão exatamente a mesma resposta', async () => {
    const { dep } = dependenciasSomenteLeitura(golden02.snapshot, golden02.hoje);
    const a = await simularCompra(dep, TX, entrada({ meio_id: 'nao-existe' }));
    const b = await simularCompra(dep, TX, entrada({ meio_id: 'f0000000-0000-4000-8000-0000000000ff' }));
    expect(a).toEqual(b);
    expect(JSON.parse(a.conteudo)).toMatchObject({ faltando: [{ campo: 'meio_id' }] });
  });

  it('entrada com chave extra é recusada', async () => {
    const { dep } = dependenciasSomenteLeitura(golden02.snapshot, golden02.hoje);
    expect((await simularCompra(dep, TX, { ...entrada(), outro: 1 })).erro).toBe(true);
  });
});
