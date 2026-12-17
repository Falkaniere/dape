import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { centavos } from '../../src/tipos/marcas.js';
import { mesmoNumero, numerosCanonicos } from '../../src/ia/numeros-canonicos.js';
import { mesPorExtenso, resumoProjecao, resumoSimulacao } from '../../src/ia/resumo-para-ia.js';
import { projetar } from '../../src/projecao/projetar.js';
import { simularCompra } from '../../src/projecao/simular-compra.js';
import { arbitrarioDeSnapshot, HOJE } from '../propriedades/geradores.js';
import { d, snapshotVazio, contaCorrente } from '../projecao/helpers.js';
import { golden01, golden02 } from '../projecao/goldens.js';

const params = (g: number) => ({ gastoDiario: centavos(g), estrategiaSobra: 'avalanche' as const });

describe('mesPorExtenso', () => {
  it('maio de 2027', () => expect(mesPorExtenso('2027-05' as never)).toBe('maio de 2027'));
  it('março de 2027', () => expect(mesPorExtenso('2027-03' as never)).toBe('março de 2027'));
});

describe('resumoProjecao', () => {
  it('com saída: frase do mês e valores formatados pelo core', () => {
    const r = resumoProjecao(projetar(golden01(), d('2027-01-01'), params(5000)), d('2027-01-01'));
    expect(r.texto).toContain('Você sai do buraco em fevereiro de 2027.');
    expect(r.texto).toContain('R$ 1.390,00');
    expect(r.texto).toContain('R$ 1.090,00');
    expect(r.numeros).toEqual(expect.arrayContaining([{ tipo: 'competencia', c: '2027-02' }, { tipo: 'valor', centavos: 139000 }]));
  });
  it('dívida que cresce: diz que não há mês de saída', () => {
    const s = golden02();
    s.rendas = [];
    const r = resumoProjecao(projetar(s, d('2027-03-01'), { ...params(3000), horizonteMeses: 24 }), d('2027-03-01'));
    expect(r.texto).toContain('dívida cresce');
    expect(r.texto).not.toContain('Você sai do buraco');
  });
  it('meses com caixa negativo são listados', () => {
    const s = snapshotVazio();
    s.contas.push(contaCorrente('cc'));
    s.saldosInformados.push({ contaId: 'cc', dividaId: null, data: d('2026-12-31'), valor: centavos(0) });
    const r = resumoProjecao(projetar(s, d('2027-01-01'), { ...params(100), horizonteMeses: 3 }), d('2027-01-01'));
    expect(r.texto).toContain('O caixa fica negativo em janeiro de 2027');
  });
  it('incompleta: lista o que falta, sem número inventado', () => {
    const s = snapshotVazio();
    s.contas.push(contaCorrente('cc'));
    const r = resumoProjecao(projetar(s, d('2027-01-01'), params(0)), d('2027-01-01'));
    expect(r.texto).toBe('Faltam dados para calcular: Qual é o saldo de Conta Itaú?');
    expect(r.numeros).toEqual([]);
  });
  it('propriedade: todo número do texto reaparece em numerosCanonicos(texto)', async () => {
    await fc.assert(
      fc.property(arbitrarioDeSnapshot, fc.integer({ min: 0, max: 10_000 }), (s, g) => {
        const r = resumoProjecao(projetar(s, HOJE, { ...params(g), horizonteMeses: 24 }), HOJE);
        const doTexto = numerosCanonicos(r.texto, HOJE);
        return r.numeros.length === doTexto.length && r.numeros.every((n) => doTexto.some((m) => mesmoNumero(n, m)));
      }),
      { numRuns: 300 },
    );
  });
});

describe('resumoSimulacao', () => {
  const compra = { valor: centavos(180000), nParcelas: 10, taxa: null, meio: { cartaoId: 'cart' }, data: d('2027-01-20') };
  const base = () => {
    const s = golden01();
    s.cartoes.push({ id: 'cart', nome: 'Itaú', diaFechamento: 3, diaVencimento: 10, contaPagamentoId: 'cc' });
    return s;
  };
  it('compara antes e depois e sugere o limite diário', () => {
    const r = resumoSimulacao(simularCompra(base(), d('2027-01-01'), params(5000), compra), d('2027-01-01'));
    expect(r.texto).toContain('fevereiro de 2027');
    expect(r.texto).toContain('R$ 23,89');
    expect(r.numeros.length).toBeGreaterThan(0);
  });
  it('incompleta', () => {
    const s = base();
    s.saldosInformados = [];
    const r = resumoSimulacao(simularCompra(s, d('2027-01-01'), params(5000), compra), d('2027-01-01'));
    expect(r.texto).toBe('Faltam dados para simular esta compra.');
  });
});

