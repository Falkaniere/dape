import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@dape/core';
import { queryNumbers } from '@/server/ai/tools/query-numbers';
import { TODAY, aboveCeilingSnapshot, nowSnapshot, reais, shortMonthSnapshot } from '../../../fixtures/now-snapshot';
import { d, tx } from '../../../../../../packages/core/test/projection/helpers';
import { TX, readOnlyDependencies } from './support';

const ask = async (question: string, month: string | null = null, snapshot: Snapshot = nowSnapshot) => {
  const { dep } = readOnlyDependencies(snapshot, TODAY, [{ category: 'mercado', amount: reais(900) }]);
  return queryNumbers(dep, TX, { question, reference_month_text: month });
};
const text = async (...a: Parameters<typeof ask>) => (await ask(...a)).content;

describe('query_numbers', () => {
  it('left_to_spend says the same as Agora, with the pace as an estimate', async () => {
    const t = await text('left_to_spend');
    expect(t).toContain('Ainda cabem R$ 323 no que vence no cartão em fevereiro.');
    expect(t).toContain('Dá R$ 26,91 por dia até fechar, em 12 dias.');
    expect(t).toContain('Estimativa: no ritmo atual, a fatura passa R$ 889,75 do teto');
    expect(t).toContain('Saldo hoje: R$ 1.245.');
  });
  it('left_to_spend also says that the money runs out before the statement', async () => {
    expect(await text('left_to_spend', null, shortMonthSnapshot)).toContain('Antes disso vai faltar dinheiro: janeiro termina em −R$ 85.');
  });
  it('above the ceiling there is no amount per day', async () => {
    const t = await text('left_to_spend', null, aboveCeilingSnapshot);
    expect(t).toContain('O cartão passou R$ 407 do teto de fevereiro.');
    expect(t).not.toContain('por dia até fechar');
  });
  it('without a card, says how the month ends too', async () => {
    const t = await text('left_to_spend', null, { ...nowSnapshot, cards: [], transactions: [], installments: [], statements: [] });
    expect(t).toContain('Sem cartão, janeiro termina em −R$ 3.855.');
  });
  it('outlook says when it runs out, the lowest point and that it is an estimate', async () => {
    const t = await text('outlook');
    expect(t).toContain('O dinheiro acaba em fevereiro');
    expect(t).toContain('O fundo do poço é agosto, com −R$ 4.630,75.');
    expect(t).toContain('É uma estimativa.');
  });
  it('month reads the month in several spellings and marks each line as fact or estimate', async () => {
    const t = await text('month', '02/2027');
    expect(t).toContain('Em fevereiro entram R$ 8.488, saem R$ 10.192,75 e o saldo no fim do mês é −R$ 889,75');
    expect(t).toContain('(fato)');
    expect(t).toContain('(estimativa)');
    for (const spelling of ['2027-02', '2027-02-15', '2/2027']) expect(await text('month', spelling)).toBe(t);
  });
  it('without a readable month, or outside the period, it is an error with an instruction', async () => {
    expect(await ask('month')).toMatchObject({ error: true, content: expect.stringContaining('Preciso do mês') });
    expect(await ask('month', '02/2031')).toMatchObject({ error: true, content: expect.stringContaining('fora do período') });
  });
  it('spending keeps third parties and installments out of the categories', async () => {
    const t = await text('spending');
    expect(t).toContain('Mercado: R$ 1.180 de um teto de R$ 900, R$ 280 acima.');
    expect(t).toContain('Parcelas, fora das categorias: R$ 1.128.');
    expect(t).toContain('Compras de outras pessoas, que não são gasto seu: R$ 240.');
  });
  it('habits says the patterns of the last 3 statements', async () => {
    const t = await text('habits');
    expect(t).toContain('Faturas de novembro, dezembro e janeiro (Cartão principal):');
    expect(t).toContain('Gasto típico: R$ 3.307,50 por fatura, sem contar parcelas.');
  });
  it('bills lists what is due and when the installments get lighter', async () => {
    const t = await text('bills');
    expect(t).toContain('Luz, 15 de janeiro: R$ 245.');
    expect(t).toContain('falta pagar R$ 5.352.');
  });
  it('keeps the warnings of the screens: estimated ceiling, missing history and last month unpaid', async () => {
    const pix = ['2026-10-10', '2026-11-10', '2026-12-10'].map((date, i) => tx(`pix-${i}`, { accountId: 'cc', date: d(date), amount: reais(900) }));
    expect(await text('left_to_spend', null, { ...nowSnapshot, transactions: [...nowSnapshot.transactions, ...pix] })).toContain('Estimativa: o teto já desconta');
    const noHistory: Snapshot = { ...nowSnapshot, statements: [], transactions: [], installments: [] };
    expect(await text('month', '02/2027', noHistory)).toContain('Faltam aqui os gastos do dia a dia');
    const { dep } = readOnlyDependencies(nowSnapshot, d('2027-02-08'));
    expect((await queryNumbers(dep, TX, { question: 'bills', reference_month_text: null })).content).toContain('Sem pagamento anotado em janeiro');
  });
  it('a negative ceiling is not called the most the statement can have', async () => {
    const poor: Snapshot = { ...nowSnapshot, incomes: nowSnapshot.incomes.map((i) => ({ ...i, amount: reais(100) })) };
    const t = await text('left_to_spend', null, poor);
    expect(t).toContain('Mesmo sem ela, fevereiro já terminaria em −R$');
    expect(t).not.toContain('O teto é −');
  });
  it('says what is missing instead of a number', async () => {
    const empty: Snapshot = { ...nowSnapshot, reportedBalances: [] };
    expect(await text('left_to_spend', null, empty)).toContain('O saldo de hoje das suas contas');
    expect(await text('outlook', null, empty)).toContain('Falta informar no app para calcular');
  });
  it('an unknown question is refused', async () => {
    expect((await ask('exit_month')).error).toBe(true);
  });
});
