import { describe, expect, it } from 'vitest';
import { listarContas } from '@/server/ia/tools/listar-contas';
import { TX, dependenciasSomenteLeitura, golden02 } from './apoio';

describe('listar_contas', () => {
  const { dep } = dependenciasSomenteLeitura(golden02.snapshot, golden02.hoje);

  it('devolve nomes e ids de contas e cartões', async () => {
    const r = await listarContas(dep, TX, { tipo: 'todas' });
    expect(r.erro).toBe(false);
    const corpo = JSON.parse(r.conteudo) as { contas: { id: string; nome: string }[]; cartoes: { id: string }[] };
    expect(corpo.contas[0]).toMatchObject({ id: 'cc', nome: 'Conta Itaú' });
    expect(corpo.cartoes[0]).toMatchObject({ id: 'cart', nome: 'Itaú' });
  });

  it('não devolve saldos nem valores de movimento', async () => {
    const r = await listarContas(dep, TX, { tipo: 'todas' });
    expect(r.conteudo).not.toMatch(/saldo|valor|caixa|posicao/i);
  });

  it('filtra por tipo', async () => {
    const r = await listarContas(dep, TX, { tipo: 'cartoes' });
    expect(Object.keys(JSON.parse(r.conteudo) as object)).toEqual(['cartoes']);
  });

  it('entrada inválida volta como erro com instrução', async () => {
    const r = await listarContas(dep, TX, { tipo: 'tudo' });
    expect(r).toMatchObject({ erro: true });
    expect(r.conteudo).toMatch(/Revise os campos/);
  });
});
