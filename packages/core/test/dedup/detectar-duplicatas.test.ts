import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { centavos } from '../../src/tipos/marcas.js';
import { detectarDuplicatas } from '../../src/dedup/detectar-duplicatas.js';
import type { Candidato } from '../../src/dedup/detectar-duplicatas.js';
import { c, d, lanc, parcela, R } from '../projecao/helpers.js';

const candidato = (sobre: Partial<Candidato> = {}): Candidato => ({
  valor: R(8490), data: d('2027-03-13'), contaId: null, cartaoId: 'cart', origem: 'pdf', idExterno: null, parcela: null, ...sobre,
});
const manual = lanc('manual', { tipo: 'despesa', valor: R(8490), cartaoId: 'cart', data: d('2027-03-12'), origem: 'manual' });

describe('detectarDuplicatas', () => {
  it('manual de 8490 em 12/03 + PDF de 8490 em 13/03 no mesmo cartão → provável', () => {
    expect(detectarDuplicatas(candidato(), [manual], [])).toEqual([{ tipo: 'provavel', lancamentoId: 'manual' }]);
  });
  it('o mesmo em 20/03 → nada', () => {
    expect(detectarDuplicatas(candidato({ data: d('2027-03-20') }), [manual], [])).toEqual([]);
  });
  it('limite de ±3 dias: 15/03 ainda é provável, 16/03 não', () => {
    expect(detectarDuplicatas(candidato({ data: d('2027-03-15') }), [manual], [])).toHaveLength(1);
    expect(detectarDuplicatas(candidato({ data: d('2027-03-16') }), [manual], [])).toEqual([]);
  });
  it('mesma origem + id externo → mesmo_id_externo (certa)', () => {
    const existente = lanc('ofx1', { tipo: 'despesa', valor: R(1), contaId: 'cc', data: d('2027-01-01'), origem: 'ofx', idExterno: 'abc' });
    const r = detectarDuplicatas(candidato({ origem: 'ofx', idExterno: 'abc', cartaoId: null, contaId: 'cc' }), [existente], []);
    expect(r).toContainEqual({ tipo: 'mesmo_id_externo', lancamentoId: 'ofx1' });
  });
  it('id externo igual em origens diferentes não conta', () => {
    const existente = lanc('x', { tipo: 'despesa', valor: R(1), contaId: 'cc', origem: 'csv', idExterno: 'abc' });
    expect(detectarDuplicatas(candidato({ origem: 'ofx', idExterno: 'abc' }), [existente], [])).toEqual([]);
  });
  it('"PARC 03/10" de 18000 com um lançamento de 180000 em 10x existente → parcela_conhecida', () => {
    const tv = lanc('tv', { tipo: 'despesa', valor: R(180000), cartaoId: 'cart', data: d('2027-01-20'), nParcelas: 10 });
    const parcelas = [parcela('tv', 3, 10, 18000, c('2027-04'))];
    const r = detectarDuplicatas(candidato({ valor: R(18000), parcela: { numero: 3, total: 10 } }), [tv], parcelas);
    expect(r).toEqual([{ tipo: 'parcela_conhecida', lancamentoId: 'tv' }]);
  });
  it('parcela de outro número ou valor não é conhecida', () => {
    const tv = lanc('tv', { tipo: 'despesa', valor: R(180000), cartaoId: 'cart', nParcelas: 10 });
    const parcelas = [parcela('tv', 3, 10, 18000, c('2027-04'))];
    expect(detectarDuplicatas(candidato({ valor: R(18000), parcela: { numero: 4, total: 10 } }), [tv], parcelas)).toEqual([]);
    expect(detectarDuplicatas(candidato({ valor: R(17000), parcela: { numero: 3, total: 10 } }), [tv], parcelas)).toEqual([]);
  });
  it('cartões diferentes → nada', () => {
    expect(detectarDuplicatas(candidato({ cartaoId: 'outro' }), [manual], [])).toEqual([]);
  });
  it('conta versus cartão → nada', () => {
    expect(detectarDuplicatas(candidato({ cartaoId: null, contaId: 'cc' }), [manual], [])).toEqual([]);
  });
  it('a descrição não entra na regra', () => {
    const outra = { ...manual, id: 'outra', descricao: 'completamente diferente' };
    expect(detectarDuplicatas(candidato(), [outra], [])).toEqual([{ tipo: 'provavel', lancamentoId: 'outra' }]);
  });

  it('propriedade: valores diferentes nunca geram provável', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000_000 }), fc.integer({ min: 1, max: 1_000_000 }), fc.integer({ min: -3, max: 3 }), (a, b, desvio) => {
        fc.pre(a !== b);
        const existente = lanc('e', { tipo: 'despesa', valor: centavos(a), cartaoId: 'cart', data: d('2027-03-12') });
        const dia = String(12 + desvio).padStart(2, '0');
        const r = detectarDuplicatas(candidato({ valor: centavos(b), data: d(`2027-03-${dia}`) }), [existente], []);
        return r.every((x) => x.tipo !== 'provavel');
      }),
      { numRuns: 1000 },
    );
  });
});
