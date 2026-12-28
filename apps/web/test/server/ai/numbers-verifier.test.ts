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

  it('honest spellings of what the tools said are accepted', () => {
    const tool = ['O dinheiro acaba em fevereiro. Fatura: fecha em 25 de janeiro e vence em 5 de fevereiro.'];
    for (const text of ['Acaba em fevereiro de 2027.', 'Fecha em 25/01 e vence em 05/02.', 'Vence em 5 de fevereiro de 2027.', 'Em 02/2027 acaba.']) {
      expect([text, verifyNumbers(text, sources({ toolResults: tool }), TODAY)]).toEqual([text, { ok: true }]);
    }
    expect(verifyNumbers('Vence em 6 de fevereiro.', sources({ toolResults: tool }), TODAY).ok).toBe(false);
    expect(verifyNumbers('Acaba em fevereiro de 2031.', sources({ toolResults: tool }), TODAY).ok).toBe(false);
  });

  it('the months the user abbreviates or calls next and last have a source', () => {
    for (const said of ['e em jul?', 'e no mês 7?', 'e em 07/2027?']) expect(verifyNumbers('Em julho fica assim.', sources({ userMessages: [said] }), TODAY)).toEqual({ ok: true });
    expect(verifyNumbers('Em fevereiro e em dezembro.', sources(), TODAY)).toEqual({ ok: true });
    expect(verifyNumbers('Volta em jul.', sources(), TODAY)).toEqual({ ok: false, monthWithoutSource: 'julho' });
    expect(verifyNumbers('É um marco importante.', sources(), TODAY)).toEqual({ ok: true });
  });

  it('text without numbers → ok', () => {
    expect(verifyNumbers('Combinado, vou anotar.', sources(), TODAY)).toEqual({ ok: true });
  });

  it('reports the FIRST number without a source', () => {
    const r = verifyNumbers('São R$ 10,00 e R$ 20,00.', sources({ userMessages: ['paguei 10,00'] }), TODAY);
    expect(r).toEqual({ ok: false, numberWithoutSource: { type: 'amount', cents: 2000 } });
  });
});
