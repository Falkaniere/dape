import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { competencia, dataCivil } from '../../src/tipos/marcas.js';
import { feriadosBancariosNacionais } from '../../src/calendario/feriados.js';
import { deDiasEpoch, paraDiasEpoch, somarMeses } from '../../src/calendario/datas.js';
import { datasPadraoDaFatura, faturaDaCompra } from '../../src/calendario/fatura-da-compra.js';

const d = dataCivil;
const c = competencia;
const feriados = (ano: number) => feriadosBancariosNacionais(ano);
const cartao = { diaFechamento: 3, diaVencimento: 10 };

describe('datasPadraoDaFatura', () => {
  it('fechamento antes do vencimento: mesmo mês', () => {
    expect(datasPadraoDaFatura(c('2027-03'), cartao, feriados(2027))).toEqual({ fechaEm: '2027-03-03', venceEm: '2027-03-10' });
  });
  it('fechamento depois do vencimento: mês anterior', () => {
    expect(datasPadraoDaFatura(c('2027-03'), { diaFechamento: 30, diaVencimento: 7 }, feriados(2027))).toEqual({
      fechaEm: '2027-02-28',
      venceEm: '2027-03-08',
    });
  });
  it('vencimento em sábado vai para segunda (o fechamento não é ajustado)', () => {
    expect(datasPadraoDaFatura(c('2027-04'), { diaFechamento: 3, diaVencimento: 10 }, feriados(2027))).toEqual({
      fechaEm: '2027-04-03',
      venceEm: '2027-04-12',
    });
  });
});

describe('faturaDaCompra (fecha dia 3, vence dia 10)', () => {
  const f = (data: string) => faturaDaCompra(d(data), cartao, [], feriados);
  it('20/02 cai na fatura de março', () => {
    expect(f('2027-02-20')).toEqual({
      competencia: '2027-03',
      fechaEm: '2027-03-03',
      venceEm: '2027-03-10',
      faturaId: null,
    });
  });
  it('compra no dia do fechamento vai para a próxima', () => expect(f('2027-03-03').competencia).toBe('2027-04'));
  it('compra no dia anterior ao fechamento fica', () => expect(f('2027-03-02').competencia).toBe('2027-03'));
  it('fecha 30 / vence 7: compra em 31/01 cai em março, com fechamento em 28/02', () => {
    const r = faturaDaCompra(d('2027-01-31'), { diaFechamento: 30, diaVencimento: 7 }, [], feriados);
    expect(r.competencia).toBe('2027-03');
    expect(r.fechaEm).toBe('2027-02-28');
  });
  it('usa a fatura conhecida quando o banco mudou a data de fechamento', () => {
    const conhecida = { id: 'f-mar', competencia: c('2027-03'), fechaEm: d('2027-03-05'), venceEm: d('2027-03-12') };
    const r = faturaDaCompra(d('2027-03-04'), cartao, [conhecida], feriados);
    expect(r).toEqual({ competencia: '2027-03', fechaEm: '2027-03-05', venceEm: '2027-03-12', faturaId: 'f-mar' });
  });
  it('propriedade: fechaEm(anterior) <= compra < fechaEm(escolhida)', async () => {
    const inicio = paraDiasEpoch(d('2026-01-01'));
    const fim = paraDiasEpoch(d('2029-12-31'));
    await fc.assert(
      fc.property(
        fc.integer({ min: inicio, max: fim }),
        fc.integer({ min: 1, max: 31 }),
        fc.integer({ min: 1, max: 31 }),
        (n, diaFechamento, diaVencimento) => {
          const cart = { diaFechamento, diaVencimento };
          const compra = deDiasEpoch(n);
          const r = faturaDaCompra(compra, cart, [], feriados);
          const anterior = datasPadraoDaFatura(somarMeses(r.competencia, -1), cart, feriados(2026));
          return anterior.fechaEm <= compra && compra < r.fechaEm;
        },
      ),
      { numRuns: 1000 },
    );
  });
});
