import { describe, expect, it } from 'vitest';
import { dateCivil } from '@dape/core';
import { verifyNumbers } from '@/server/ai/verifier-numbers';

const Today = dateCivil('2027-01-05');
const sources = (about: Partial<Parameters<typeof verifyNumbers>[1]> = {}) => ({ toolResults: [], messagesUser: [], namesAccounts: [], ...about });

describe('verifyNumbers', () => {
  it('"ganho 4.500" said by the user and "salário de R$ 4.500,00" in the answer → ok', () => {
    const r = verifyNumbers('Anotei seu salário de R$ 4.500,00.', sources({ messagesUser: ['ganho 4.500'] }), Today);
    expect(r).toEqual({ ok: true });
  });

  it('"sobram R$ 1.300" is the AI\'s math: no source → fails and points to the number', () => {
    const r = verifyNumbers('Então sobram R$ 1.300 por mês.', sources({ messagesUser: ['ganho 4.500 e gasto uns 3.200'] }), Today);
    expect(r).toEqual({ ok: false, numberWithoutSource: { type: 'value', cents: 130_000 } });
  });

  it('a number that came from the tool_result → ok', () => {
    const r = verifyNumbers('Você pode gastar R$ 54,40 por dia.', sources({ toolResults: ['Para sair em fevereiro de 2027, gaste no máximo R$ 54,40 por dia.'] }), Today);
    expect(r).toEqual({ ok: true });
  });

  it('a number inside the account name ("Itaú 360") is allowed', () => {
    expect(verifyNumbers('Usei a conta Itaú 360.', sources({ namesAccounts: ['Itaú 360'] }), Today)).toEqual({ ok: true });
  });

  it('today\'s date is allowed', () => {
    expect(verifyNumbers('Hoje é 05/01/2027.', sources(), Today)).toEqual({ ok: true });
  });

  it('text without numbers → ok', () => {
    expect(verifyNumbers('Combinado, vou anotar.', sources(), Today)).toEqual({ ok: true });
  });

  it('reports the FIRST number without a source', () => {
    const r = verifyNumbers('São R$ 10,00 e R$ 20,00.', sources({ messagesUser: ['paguei 10,00'] }), Today);
    expect(r).toEqual({ ok: false, numberWithoutSource: { type: 'value', cents: 2000 } });
  });
});
