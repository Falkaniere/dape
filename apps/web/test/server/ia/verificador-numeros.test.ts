import { describe, expect, it } from 'vitest';
import { dataCivil } from '@dape/core';
import { verificarNumeros } from '@/server/ia/verificador-numeros';

const HOJE = dataCivil('2027-01-05');
const fontes = (sobre: Partial<Parameters<typeof verificarNumeros>[1]> = {}) => ({ toolResults: [], mensagensUsuario: [], nomesContas: [], ...sobre });

describe('verificarNumeros', () => {
  it('"ganho 4.500" dito pelo usuário e "salário de R$ 4.500,00" na resposta → ok', () => {
    const r = verificarNumeros('Anotei seu salário de R$ 4.500,00.', fontes({ mensagensUsuario: ['ganho 4.500'] }), HOJE);
    expect(r).toEqual({ ok: true });
  });

  it('"sobram R$ 1.300" é conta da IA: sem fonte → falha e aponta o número', () => {
    const r = verificarNumeros('Então sobram R$ 1.300 por mês.', fontes({ mensagensUsuario: ['ganho 4.500 e gasto uns 3.200'] }), HOJE);
    expect(r).toEqual({ ok: false, numeroSemFonte: { tipo: 'valor', centavos: 130_000 } });
  });

  it('número que veio do tool_result → ok', () => {
    const r = verificarNumeros('Você pode gastar R$ 54,40 por dia.', fontes({ toolResults: ['Para sair em fevereiro de 2027, gaste no máximo R$ 54,40 por dia.'] }), HOJE);
    expect(r).toEqual({ ok: true });
  });

  it('número dentro do nome da conta ("Itaú 360") é permitido', () => {
    expect(verificarNumeros('Usei a conta Itaú 360.', fontes({ nomesContas: ['Itaú 360'] }), HOJE)).toEqual({ ok: true });
  });

  it('a data de hoje é permitida', () => {
    expect(verificarNumeros('Hoje é 05/01/2027.', fontes(), HOJE)).toEqual({ ok: true });
  });

  it('texto sem números → ok', () => {
    expect(verificarNumeros('Combinado, vou anotar.', fontes(), HOJE)).toEqual({ ok: true });
  });

  it('reporta o PRIMEIRO número sem fonte', () => {
    const r = verificarNumeros('São R$ 10,00 e R$ 20,00.', fontes({ mensagensUsuario: ['paguei 10,00'] }), HOJE);
    expect(r).toEqual({ ok: false, numeroSemFonte: { tipo: 'valor', centavos: 2000 } });
  });
});
