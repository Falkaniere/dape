import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { centavos } from '../../src/tipos/marcas.js';
import { gastoDiarioParaData } from '../../src/projecao/gasto-diario-para-data.js';
import { projetar } from '../../src/projecao/projetar.js';
import { c, contaCorrente, d, R, snapshotVazio } from './helpers.js';
import { golden01 } from './goldens.js';

const params = { estrategiaSobra: 'avalanche' as const };
const mesSaida = (g: number, s = golden01()) => {
  const p = projetar(s, d('2027-01-01'), { ...params, gastoDiario: centavos(g) });
  return p.tipo === 'completa' ? p.mesSaida : 'x';
};

describe('gastoDiarioParaData', () => {
  it('golden 01, alvo fevereiro: 5440 por dia (conta feita à mão)', () => {
    expect(gastoDiarioParaData(golden01(), d('2027-01-01'), c('2027-02'), params)).toEqual({ ok: true, valor: 5440 });
  });
  it('golden 01, alvo janeiro: 1483 por dia', () => {
    expect(gastoDiarioParaData(golden01(), d('2027-01-01'), c('2027-01'), params)).toEqual({ ok: true, valor: 1483 });
  });
  it('é o maior g que ainda sai até o alvo', () => {
    const r = gastoDiarioParaData(golden01(), d('2027-01-01'), c('2027-02'), params);
    if (!r.ok || r.valor === null) throw new Error('esperava valor');
    expect(mesSaida(r.valor)! <= '2027-02').toBe(true);
    expect(mesSaida(r.valor + 1)! > '2027-02').toBe(true);
  });
  it('alvo impossível devolve ok(null)', () => {
    const s = snapshotVazio();
    s.contas.push(contaCorrente('cc'));
    s.saldosInformados.push({ contaId: 'cc', dividaId: null, data: d('2026-12-31'), valor: R(-100000) });
    expect(gastoDiarioParaData(s, d('2027-01-01'), c('2027-03'), params)).toEqual({ ok: true, valor: null });
  });
  it('respeita o teto', () => {
    expect(gastoDiarioParaData(golden01(), d('2027-01-01'), c('2027-02'), params, centavos(3000))).toEqual({ ok: true, valor: 3000 });
  });
  it('dados incompletos → incompleta', () => {
    const s = snapshotVazio();
    s.contas.push(contaCorrente('cc'));
    expect(gastoDiarioParaData(s, d('2027-01-01'), c('2027-03'), params)).toEqual({ ok: false, erro: 'incompleta' });
  });
  it('propriedade: maximalidade para alvos aleatórios', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 8 }), (mesesAdiante) => {
        const alvo = c(`2027-${String(1 + mesesAdiante).padStart(2, '0')}`);
        const r = gastoDiarioParaData(golden01(), d('2027-01-01'), alvo, params);
        if (!r.ok) return false;
        if (r.valor === null) return mesSaida(0) === null || (mesSaida(0) as string) > alvo;
        return (mesSaida(r.valor) as string) <= alvo && (r.valor === 100000 || (mesSaida(r.valor + 1) as string | null) === null || (mesSaida(r.valor + 1) as string) > alvo);
      }),
      { numRuns: 30 },
    );
  });
});
