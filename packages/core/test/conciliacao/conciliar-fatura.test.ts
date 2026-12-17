import { describe, expect, it } from 'vitest';
import { conciliarFatura } from '../../src/conciliacao/conciliar-fatura.js';
import { c, contaCorrente, d, lanc, R, snapshotVazio } from '../projecao/helpers.js';

function comFatura(totalInformado: number | null) {
  const s = snapshotVazio();
  s.contas.push(contaCorrente('cc'));
  s.cartoes.push({ id: 'cart', nome: 'Itaú', diaFechamento: 3, diaVencimento: 10, contaPagamentoId: 'cc' });
  s.faturas.push({ id: 'f-mar', cartaoId: 'cart', competencia: c('2027-03'), fechaEm: d('2027-03-03'), venceEm: d('2027-03-10'), totalInformado: totalInformado === null ? null : R(totalInformado) });
  s.lancamentos.push(lanc('a', { tipo: 'despesa', valor: R(30000), cartaoId: 'cart', data: d('2027-02-10') }));
  s.lancamentos.push(lanc('b', { tipo: 'despesa', valor: R(18000), cartaoId: 'cart', data: d('2027-02-15') }));
  s.lancamentos.push(lanc('fora', { tipo: 'despesa', valor: R(99999), cartaoId: 'cart', data: d('2027-03-20') }));
  return s;
}

describe('conciliarFatura', () => {
  it('informado 50000 e calculado 48000 → diferença 2000', () => {
    expect(conciliarFatura('f-mar', comFatura(50000))).toEqual({ calculado: 48000, informado: 50000, diferenca: 2000 });
  });
  it('sem total informado: diferença nula', () => {
    expect(conciliarFatura('f-mar', comFatura(null))).toEqual({ calculado: 48000, informado: null, diferenca: null });
  });
  it('informado menor que o calculado: diferença negativa', () => {
    expect(conciliarFatura('f-mar', comFatura(47000)).diferenca).toBe(-1000);
  });
  it('estorno na mesma fatura reduz o calculado', () => {
    const s = comFatura(null);
    s.lancamentos.push(lanc('e', { tipo: 'estorno', valor: R(8000), cartaoId: 'cart', estornaId: 'a', data: d('2027-02-20') }));
    expect(conciliarFatura('f-mar', s).calculado).toBe(40000);
  });
  it('fatura desconhecida → zeros', () => {
    expect(conciliarFatura('nao-existe', comFatura(1))).toEqual({ calculado: 0, informado: null, diferenca: null });
  });
});
