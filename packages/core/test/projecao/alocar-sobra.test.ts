import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { centavos, ppm } from '../../src/tipos/marcas.js';
import { alocarSobra } from '../../src/projecao/alocar-sobra.js';

const div = (id: string, saldo: number, taxa: number, prioridade = 0) => ({ id, saldo: centavos(saldo), taxa: ppm(taxa), prioridade });

describe('alocarSobra', () => {
  it('avalanche: maior taxa primeiro, o resto vai para a próxima', () => {
    const r = alocarSobra(centavos(100000), [div('A', 50000, 145000), div('B', 200000, 80000)], 'avalanche');
    expect(r).toEqual([{ id: 'A', valor: 50000 }, { id: 'B', valor: 50000 }]);
  });
  it('avalanche: empate de taxa vai pela menor prioridade, depois pelo id', () => {
    const r = alocarSobra(centavos(10), [div('b', 100, 1000, 2), div('a', 100, 1000, 2), div('c', 100, 1000, 1)], 'avalanche');
    expect(r).toEqual([{ id: 'c', valor: 10 }]);
    const r2 = alocarSobra(centavos(10), [div('b', 100, 1000, 2), div('a', 100, 1000, 2)], 'avalanche');
    expect(r2).toEqual([{ id: 'a', valor: 10 }]);
  });
  it('ordem manual: pela prioridade, ignorando a taxa', () => {
    const r = alocarSobra(centavos(100000), [div('A', 50000, 145000, 2), div('B', 200000, 80000, 1)], 'ordem_manual');
    expect(r).toEqual([{ id: 'B', valor: 100000 }]);
  });
  it('nunca paga além do saldo e ignora sobra ≤ 0 ou saldo ≤ 0', () => {
    expect(alocarSobra(centavos(1000), [div('A', 300, 1000)], 'avalanche')).toEqual([{ id: 'A', valor: 300 }]);
    expect(alocarSobra(centavos(0), [div('A', 300, 1000)], 'avalanche')).toEqual([]);
    expect(alocarSobra(centavos(-5), [div('A', 300, 1000)], 'avalanche')).toEqual([]);
    expect(alocarSobra(centavos(500), [div('A', 0, 1000)], 'avalanche')).toEqual([]);
  });
  it('propriedade: soma = min(sobra, Σ saldos) e nenhuma parcela passa do saldo', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.array(fc.record({ saldo: fc.integer({ min: 0, max: 500_000 }), taxa: fc.integer({ min: 0, max: 200_000 }), prioridade: fc.integer({ min: 0, max: 5 }) }), { maxLength: 5 }),
        fc.constantFrom('avalanche' as const, 'ordem_manual' as const),
        (sobra, lista, estrategia) => {
          const dividas = lista.map((x, i) => div(`d${i}`, x.saldo, x.taxa, x.prioridade));
          const r = alocarSobra(centavos(sobra), dividas, estrategia);
          const soma = r.reduce((t, x) => t + x.valor, 0);
          const totalSaldos = dividas.reduce((t, x) => t + x.saldo, 0);
          return soma === Math.min(sobra, totalSaldos) && r.every((x) => x.valor <= (dividas.find((d) => d.id === x.id)?.saldo ?? 0));
        },
      ),
      { numRuns: 1000 },
    );
  });
});
