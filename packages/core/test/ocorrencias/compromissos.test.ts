import { describe, expect, it } from 'vitest';
import { centavos, competencia, dataCivil } from '../../src/tipos/marcas.js';
import { feriadosBancariosNacionais } from '../../src/calendario/feriados.js';
import { ocorrenciaCompromisso } from '../../src/ocorrencias/compromissos.js';
import type { Compromisso } from '../../src/ocorrencias/compromissos.js';

const c = competencia;
const feriados = feriadosBancariosNacionais(2027);

const ipva: Compromisso = {
  id: 'ipva', descricao: 'IPVA', valor: centavos(60000), recorrencia: 'anual', diaVencimento: 20, mesVencimento: 3,
  inicio: dataCivil('2026-01-01'), fim: null,
};
const aluguel: Compromisso = {
  id: 'aluguel', descricao: 'Aluguel', valor: centavos(140000), recorrencia: 'mensal', diaVencimento: 5, mesVencimento: null,
  inicio: dataCivil('2027-01-01'), fim: dataCivil('2027-06-30'),
};

describe('ocorrenciaCompromisso', () => {
  it('IPVA anual ocorre só em março, e 20/03/2027 (sábado) vence segunda 22/03', () => {
    expect(ocorrenciaCompromisso(ipva, c('2027-03'), [], feriados)).toEqual({ vence: '2027-03-22', valor: 60000, paga: false });
    expect(ocorrenciaCompromisso(ipva, c('2027-02'), [], feriados)).toBeNull();
    expect(ocorrenciaCompromisso(ipva, c('2027-04'), [], feriados)).toBeNull();
  });
  it('mensal respeita o fim', () => {
    expect(ocorrenciaCompromisso(aluguel, c('2027-06'), [], feriados)).not.toBeNull();
    expect(ocorrenciaCompromisso(aluguel, c('2027-07'), [], feriados)).toBeNull();
  });
  it('mensal respeita o início', () => {
    expect(ocorrenciaCompromisso(aluguel, c('2026-12'), [], feriados)).toBeNull();
    expect(ocorrenciaCompromisso(aluguel, c('2027-01'), [], feriados)).not.toBeNull();
  });
  it('ocorrência com pagamento registrado vem paga', () => {
    const r = ocorrenciaCompromisso(ipva, c('2027-03'), [{ compromissoId: 'ipva', competencia: c('2027-03') }], feriados);
    expect(r?.paga).toBe(true);
  });
  it('pagamento de outra competência ou de outro compromisso não conta', () => {
    const pagos = [
      { compromissoId: 'aluguel', competencia: c('2027-03') },
      { compromissoId: 'ipva', competencia: c('2026-03') },
    ];
    expect(ocorrenciaCompromisso(ipva, c('2027-03'), pagos, feriados)?.paga).toBe(false);
  });
  it('única ocorre só no mês do início', () => {
    const unica: Compromisso = { ...aluguel, id: 'u', recorrencia: 'unica', inicio: dataCivil('2027-04-01'), fim: null, diaVencimento: 15 };
    expect(ocorrenciaCompromisso(unica, c('2027-04'), [], feriados)?.vence).toBe('2027-04-15');
    expect(ocorrenciaCompromisso(unica, c('2027-05'), [], feriados)).toBeNull();
  });
  it('dia 31 em mês curto vira o último dia', () => {
    const fim: Compromisso = { ...aluguel, id: 'x', diaVencimento: 31, fim: null };
    expect(ocorrenciaCompromisso(fim, c('2027-02'), [], feriados)?.vence).toBe('2027-03-01');
  });
});
