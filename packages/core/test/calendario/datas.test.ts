import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { competencia, dataCivil } from '../../src/tipos/marcas.js';
import {
  compararDatas,
  competenciaDe,
  deDiasEpoch,
  diaDaSemana,
  diasNoMes,
  diasRestantesNoMes,
  paraDiasEpoch,
  primeiroDia,
  somarDias,
  somarMeses,
  ultimoDia,
  ultimoDiaValido,
} from '../../src/calendario/datas.js';

const d = dataCivil;
const c = competencia;

describe('epoch', () => {
  it('2026-12-17 = 20804', () => expect(paraDiasEpoch(d('2026-12-17'))).toBe(20804));
  it('2028-02-29 = 21243', () => expect(paraDiasEpoch(d('2028-02-29'))).toBe(21243));
  it('1970-01-01 = 0', () => expect(paraDiasEpoch(d('1970-01-01'))).toBe(0));
  it('ida e volta (propriedade)', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: -30000, max: 60000 }), (n) => paraDiasEpoch(deDiasEpoch(n)) === n),
      { numRuns: 1000 },
    );
  });
});

describe('dia da semana', () => {
  it('2025-05-31 é sábado', () => expect(diaDaSemana(d('2025-05-31'))).toBe(6));
  it('2026-12-17 é quinta', () => expect(diaDaSemana(d('2026-12-17'))).toBe(4));
  it('1970-01-01 é quinta', () => expect(diaDaSemana(d('1970-01-01'))).toBe(4));
  it('domingo é 0', () => expect(diaDaSemana(d('2027-01-03'))).toBe(0));
});

describe('somarDias e comparar', () => {
  it('cruza o mês', () => expect(somarDias(d('2027-01-30'), 3)).toBe('2027-02-02'));
  it('negativo', () => expect(somarDias(d('2027-03-01'), -1)).toBe('2027-02-28'));
  it('comparar', () => {
    expect(compararDatas(d('2027-01-01'), d('2027-01-02'))).toBe(-1);
    expect(compararDatas(d('2027-01-02'), d('2027-01-02'))).toBe(0);
    expect(compararDatas(d('2027-01-03'), d('2027-01-02'))).toBe(1);
  });
});

describe('competências', () => {
  it('competenciaDe', () => expect(competenciaDe(d('2027-03-15'))).toBe('2027-03'));
  it('somarMeses vira o ano', () => expect(somarMeses(c('2026-12'), 1)).toBe('2027-01'));
  it('somarMeses negativo', () => expect(somarMeses(c('2027-01'), -1)).toBe('2026-12'));
  it('somarMeses 12', () => expect(somarMeses(c('2027-05'), 12)).toBe('2028-05'));
  it('diasNoMes', () => {
    expect(diasNoMes(c('2027-02'))).toBe(28);
    expect(diasNoMes(c('2028-02'))).toBe(29);
    expect(diasNoMes(c('2027-04'))).toBe(30);
    expect(diasNoMes(c('2027-01'))).toBe(31);
  });
  it('primeiro e último dia', () => {
    expect(primeiroDia(c('2027-02'))).toBe('2027-02-01');
    expect(ultimoDia(c('2028-02'))).toBe('2028-02-29');
  });
  it('ultimoDiaValido limita ao fim do mês', () => {
    expect(ultimoDiaValido(c('2027-02'), 30)).toBe('2027-02-28');
    expect(ultimoDiaValido(c('2028-02'), 30)).toBe('2028-02-29');
    expect(ultimoDiaValido(c('2027-04'), 31)).toBe('2027-04-30');
    expect(ultimoDiaValido(c('2027-01'), 10)).toBe('2027-01-10');
  });
  it('diasRestantesNoMes inclui hoje', () => {
    expect(diasRestantesNoMes(d('2027-01-01'))).toBe(31);
    expect(diasRestantesNoMes(d('2027-02-28'))).toBe(1);
  });
});
