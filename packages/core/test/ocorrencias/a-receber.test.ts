import { describe, expect, it } from 'vitest';
import { centavos, competencia, dataCivil } from '../../src/tipos/marcas.js';
import { aReceberDoMes } from '../../src/ocorrencias/a-receber.js';

const c = competencia;

describe('aReceberDoMes', () => {
  it('só entra com valor e data combinada no mês', () => {
    const itens = [
      { id: 'a', valor: centavos(5000), dataCombinada: dataCivil('2027-02-10'), quitadoEm: null },
      { id: 'b', valor: centavos(5000), dataCombinada: null, quitadoEm: null },
      { id: 'c', valor: null, dataCombinada: dataCivil('2027-02-10'), quitadoEm: null },
      { id: 'd', valor: centavos(5000), dataCombinada: dataCivil('2027-03-10'), quitadoEm: null },
    ];
    expect(aReceberDoMes(itens, c('2027-02'))).toEqual([{ id: 'a', valor: 5000, data: '2027-02-10' }]);
  });
  it('item quitado é ignorado', () => {
    const itens = [{ id: 'a', valor: centavos(5000), dataCombinada: dataCivil('2027-02-10'), quitadoEm: dataCivil('2027-02-09') }];
    expect(aReceberDoMes(itens, c('2027-02'))).toEqual([]);
  });
});
