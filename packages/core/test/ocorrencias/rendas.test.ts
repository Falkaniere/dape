import { describe, expect, it } from 'vitest';
import { centavos, competencia, dataCivil } from '../../src/tipos/marcas.js';
import { rendaDoMes } from '../../src/ocorrencias/rendas.js';
import type { Renda } from '../../src/ocorrencias/rendas.js';

const c = competencia;
const base = { id: 'r', valor: null, piso: null, dia: null, competencia: null, inicio: dataCivil('2027-01-01'), fim: null } as const;
const salario: Renda = { ...base, tipo: 'fixa', valor: centavos(520000), dia: 5 };

describe('rendaDoMes', () => {
  it('fixa sem recebimento é confirmada pelo valor declarado', () => {
    expect(rendaDoMes(salario, c('2027-02'), [])).toEqual({ valor: 520000, data: '2027-02-05', fonte: 'confirmada', divergencia: null });
  });
  it('fixa com recebimento diferente: recebida com divergência', () => {
    const r = rendaDoMes(salario, c('2027-02'), [{ rendaId: 'r', competencia: c('2027-02'), valor: centavos(500000), data: dataCivil('2027-02-06') }]);
    expect(r).toEqual({ valor: 500000, data: '2027-02-06', fonte: 'recebida', divergencia: -20000 });
  });
  it('fixa com recebimento igual: sem divergência', () => {
    const r = rendaDoMes(salario, c('2027-02'), [{ rendaId: 'r', competencia: c('2027-02'), valor: centavos(520000), data: dataCivil('2027-02-05') }]);
    expect(r?.divergencia).toBeNull();
  });
  it('fixa respeita início e fim', () => {
    expect(rendaDoMes(salario, c('2026-12'), [])).toBeNull();
    expect(rendaDoMes({ ...salario, fim: dataCivil('2027-03-31') }, c('2027-04'), [])).toBeNull();
  });
  it('pontual (13º) só na sua competência', () => {
    const decimo: Renda = { ...base, id: 'd', tipo: 'pontual', valor: centavos(300000), competencia: c('2027-12'), dia: 20 };
    expect(rendaDoMes(decimo, c('2027-12'), [])).toEqual({ valor: 300000, data: '2027-12-20', fonte: 'confirmada', divergencia: null });
    expect(rendaDoMes(decimo, c('2027-11'), [])).toBeNull();
  });
  it('pontual sem dia entra no último dia do mês (conservador)', () => {
    const ferias: Renda = { ...base, id: 'f', tipo: 'pontual', valor: centavos(100000), competencia: c('2027-02') };
    expect(rendaDoMes(ferias, c('2027-02'), [])?.data).toBe('2027-02-28');
  });
  it('variável com piso 0 vale 0 pela fonte piso', () => {
    const bico: Renda = { ...base, id: 'v', tipo: 'variavel', piso: centavos(0) };
    expect(rendaDoMes(bico, c('2027-02'), [])).toMatchObject({ valor: 0, fonte: 'piso' });
  });
  it('variável com recebimento conta o que foi recebido', () => {
    const bico: Renda = { ...base, id: 'v', tipo: 'variavel', piso: centavos(10000) };
    const r = rendaDoMes(bico, c('2027-02'), [{ rendaId: 'v', competencia: c('2027-02'), valor: centavos(25000), data: dataCivil('2027-02-10') }]);
    expect(r).toMatchObject({ valor: 25000, fonte: 'recebida', divergencia: 15000 });
  });
});
