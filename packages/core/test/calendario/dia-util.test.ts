import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { dataCivil } from '../../src/tipos/marcas.js';
import { feriadosBancariosNacionais } from '../../src/calendario/feriados.js';
import { ajustarParaDiaUtil } from '../../src/calendario/dia-util.js';
import { deDiasEpoch, diaDaSemana, paraDiasEpoch, compararDatas } from '../../src/calendario/datas.js';

const d = dataCivil;

describe('ajustarParaDiaUtil', () => {
  it('sábado vai para segunda e muda o mês', () => {
    expect(ajustarParaDiaUtil(d('2025-05-31'), feriadosBancariosNacionais(2025))).toBe('2025-06-02');
  });
  it('20/11/2027 (sábado, feriado) vai para 22/11', () => {
    expect(ajustarParaDiaUtil(d('2027-11-20'), feriadosBancariosNacionais(2027))).toBe('2027-11-22');
  });
  it('dia útil comum não muda', () => {
    expect(ajustarParaDiaUtil(d('2027-03-10'), feriadosBancariosNacionais(2027))).toBe('2027-03-10');
  });
  it('feriado em dia de semana avança', () => {
    expect(ajustarParaDiaUtil(d('2027-02-08'), feriadosBancariosNacionais(2027))).toBe('2027-02-10');
  });

  it('propriedade: >= entrada, útil, a no máximo 5 dias', async () => {
    const inicio = paraDiasEpoch(d('2027-01-01'));
    const fim = paraDiasEpoch(d('2027-12-20'));
    const f = feriadosBancariosNacionais(2027);
    await fc.assert(
      fc.property(fc.integer({ min: inicio, max: fim }), (n) => {
        const entrada = deDiasEpoch(n);
        const saida = ajustarParaDiaUtil(entrada, f);
        const dow = diaDaSemana(saida);
        return (
          compararDatas(saida, entrada) >= 0 &&
          dow !== 0 &&
          dow !== 6 &&
          !f.has(saida) &&
          paraDiasEpoch(saida) - n <= 5
        );
      }),
      { numRuns: 1000 },
    );
  });
});
