import { describe, expect, it } from 'vitest';
import { centavos, ppm } from '../../src/tipos/marcas.js';
import { aplicarCompraSimulada, simularCompra } from '../../src/projecao/simular-compra.js';
import { projetar } from '../../src/projecao/projetar.js';
import type { Snapshot } from '../../src/projecao/snapshot.js';
import { d, R } from './helpers.js';
import { golden01 } from './goldens.js';

const params = { gastoDiario: centavos(5000), estrategiaSobra: 'avalanche' as const };
const hoje = d('2027-01-01');

function golden01ComCartao(): Snapshot {
  const s = golden01();
  s.cartoes.push({ id: 'cart', nome: 'Itaú', diaFechamento: 3, diaVencimento: 10, contaPagamentoId: 'cc' });
  return s;
}
const tv = { valor: R(180000), nParcelas: 10, taxa: null, meio: { cartaoId: 'cart' }, data: d('2027-01-20') };

function degraus(s: Snapshot) {
  const p = projetar(s, hoje, params);
  if (p.tipo !== 'completa') throw new Error('incompleta');
  return p.degraus;
}

describe('simularCompra', () => {
  it('TV de 1.800 em 10x sem juros no cartão: posição cai 180000 no mês da compra e o caixa perde 18000 por mês', () => {
    const s = golden01ComCartao();
    const antes = degraus(s);
    const depois = degraus(aplicarCompraSimulada(s, tv));
    expect((depois[0]?.posicaoFimMes ?? 0) - (antes[0]?.posicaoFimMes ?? 0)).toBe(-180000);
    const deltaCaixa = depois.map((x, i) => x.caixaFimMes - (antes[i]?.caixaFimMes ?? 0));
    // compra em 20/01 → faturas de fev a nov (10 competências)
    expect(deltaCaixa[0]).toBe(0);
    for (let i = 1; i <= 10; i++) expect(deltaCaixa[i]! - deltaCaixa[i - 1]!).toBe(-18000);
    expect(deltaCaixa[11]! - deltaCaixa[10]!).toBe(0);
  });

  it('compara antes e depois: a saída atrasa', () => {
    const r = simularCompra(golden01ComCartao(), hoje, params, tv);
    if (!r.ok) throw new Error('incompleta');
    expect(r.valor.antes.mesSaida).toBe('2027-02');
    expect(r.valor.depois.mesSaida).not.toBe('2027-02');
    expect(r.valor.deltaMeses).toBeGreaterThan(0);
    expect(r.valor.antes.gastoDiarioMaximoParaMesSaida).toBe(5440);
    expect((r.valor.depois.gastoDiarioMaximoParaMesSaida ?? 0)).toBeLessThan(5440);
  });

  it('compra com juros usa a tabela Price (valor total maior)', () => {
    const s = golden01ComCartao();
    const comJuros = aplicarCompraSimulada(s, { ...tv, taxa: ppm(19900) });
    expect(comJuros.lancamentos.at(-1)?.valorTotal).toBe(200280);
    expect(comJuros.parcelas.filter((p) => p.lancamentoId === 'simulacao')).toHaveLength(10);
  });

  it('compra à vista em conta sai da conta na data', () => {
    const s = golden01ComCartao();
    const v = aplicarCompraSimulada(s, { valor: R(10000), nParcelas: 1, taxa: null, meio: { contaId: 'cc' }, data: d('2027-01-20') });
    expect(v.lancamentos.at(-1)).toMatchObject({ tipo: 'despesa', contaId: 'cc', valorTotal: 10000, data: '2027-01-20' });
    expect(degraus(v)[0]?.caixaFimMes).toBe((degraus(s)[0]?.caixaFimMes ?? 0) - 10000);
  });

  it('não altera o snapshot original', () => {
    const s = golden01ComCartao();
    const copia = JSON.stringify(s);
    simularCompra(s, hoje, params, tv);
    expect(JSON.stringify(s)).toBe(copia);
  });

  it('dados incompletos → incompleta', () => {
    const s = golden01ComCartao();
    s.saldosInformados = [];
    expect(simularCompra(s, hoje, params, tv)).toEqual({ ok: false, erro: 'incompleta' });
  });
});
