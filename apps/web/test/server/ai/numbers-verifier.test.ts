import { describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import { verifyNumbers } from '@/server/ai/numbers-verifier';

const TODAY = civilDate('2027-01-05');
const sources = (over: Partial<Parameters<typeof verifyNumbers>[1]> = {}) => ({ toolResults: [], userMessages: [], accountNames: [], ...over });

describe('verifyNumbers', () => {
  it('"ganho 4.500" said by the user and "salário de R$ 4.500,00" in the answer → ok', () => {
    const r = verifyNumbers('Anotei seu salário de R$ 4.500,00.', sources({ userMessages: ['ganho 4.500'] }), TODAY);
    expect(r).toEqual({ ok: true });
  });

  it('"sobram R$ 1.300" is the AI\'s own math: no source → fails and points at the number', () => {
    const r = verifyNumbers('Então sobram R$ 1.300 por mês.', sources({ userMessages: ['ganho 4.500 e gasto uns 3.200'] }), TODAY);
    expect(r).toEqual({ ok: false, numberWithoutSource: { type: 'amount', cents: 130_000 } });
  });

  it('a number that came from the tool_result → ok', () => {
    const r = verifyNumbers('Você pode gastar R$ 54,40 por dia.', sources({ toolResults: ['Para sair em fevereiro de 2027, gaste no máximo R$ 54,40 por dia.'] }), TODAY);
    expect(r).toEqual({ ok: true });
  });

  it('a number inside the account name ("Itaú 360") is allowed', () => {
    expect(verifyNumbers('Usei a conta Itaú 360.', sources({ accountNames: ['Itaú 360'] }), TODAY)).toEqual({ ok: true });
  });

  it('today\'s date is allowed', () => {
    expect(verifyNumbers('Hoje é 05/01/2027.', sources(), TODAY)).toEqual({ ok: true });
  });

  it('a month by name needs a source: said by the user, by a tool, today or a date in digits', () => {
    expect(verifyNumbers('Volta ao azul em julho.', sources(), TODAY)).toEqual({ ok: false, monthWithoutSource: 'julho' });
    expect(verifyNumbers('Volta ao azul em julho.', sources({ toolResults: ['não volta até julho'] }), TODAY)).toEqual({ ok: true });
    expect(verifyNumbers('Em março fica assim.', sources({ userMessages: ['e em 15/03/2027?'] }), TODAY)).toEqual({ ok: true });
    expect(verifyNumbers('Em janeiro ainda cabe.', sources(), TODAY)).toEqual({ ok: true });
  });

  it('text without numbers → ok', () => {
    expect(verifyNumbers('Combinado, vou anotar.', sources(), TODAY)).toEqual({ ok: true });
  });

  it('reports the FIRST number without a source', () => {
    const r = verifyNumbers('São R$ 10,00 e R$ 20,00.', sources({ userMessages: ['paguei 10,00'] }), TODAY);
    expect(r).toEqual({ ok: false, numberWithoutSource: { type: 'amount', cents: 2000 } });
  });
});
