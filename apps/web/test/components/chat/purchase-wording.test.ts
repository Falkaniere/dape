import { describe, expect, it } from 'vitest';
import { civilDate, ppm } from '@dape/core';
import { purchaseLead, purchaseNotes, purchaseRows, purchaseText, purchaseVerdict } from '@/components/chat/purchase-wording';
import { reais } from '../../fixtures/now-snapshot';
import { tvSimulation, withBalance } from '../../fixtures/purchase-simulation';

const label = (notes: { label: string; text: string }[], name: string) => notes.find((n) => n.label === name)?.text;

describe('purchase wording', () => {
  it('the rows of the approved screen, with the tie of April and May', () => {
    expect(purchaseRows(tvSimulation())).toEqual([
      { how: 'Sem a compra', note: 'para comparar', worst: { months: 'abril', amount: '−R$ 1.318', negative: true }, back: 'julho', later: false },
      { how: '10x de R$ 180, agora', note: null, worst: { months: 'abril e maio', amount: '−R$ 1.858', negative: true }, back: 'agosto', later: true },
      { how: 'À vista no cartão, agora', note: null, worst: { months: 'abril', amount: '−R$ 3.118', negative: true }, back: 'agosto', later: true },
      { how: 'À vista no cartão em setembro', note: 'outubro termina com R$ 2.762', worst: { months: 'nenhum mês negativo piora', amount: null, negative: false }, back: 'julho', later: false },
    ]);
  });
  it('a date found by the app is said to be the first month in which it fits', () => {
    expect(purchaseRows(tvSimulation({ laterDate: null })).at(-1)).toMatchObject({ how: 'À vista no cartão em julho', note: 'primeiro mês em que cabe, agosto termina com R$ 146', back: 'julho' });
  });
  it('leads with what happens to the balance, never with yes or no', () => {
    expect(purchaseLead(tvSimulation())).toBe('Agora, piora o buraco. Em setembro, não piora nenhum mês negativo. Sem a compra, seu saldo já fica negativo de fevereiro a junho.');
    expect(purchaseVerdict(tvSimulation()).verdict).toBe('Agora, piora o buraco. Em setembro, não piora nenhum mês negativo.');
    expect(purchaseLead(tvSimulation({ laterDate: null }, {}, withBalance(10000)))).toBe('Nenhuma opção deixa o saldo negativo nem piora um mês que já é. Sem a compra, nenhum mês termina negativo até dezembro.');
    expect(purchaseLead(tvSimulation({ amount: reais(50000), laterDate: null }))).toMatch(/^Em todas as opções, o saldo fica negativo ou pior do que já estava\./);
  });
  it('separates what the user said, what is an example and what is estimated', () => {
    const said = purchaseNotes(tvSimulation());
    expect(label(said, 'Fato')).toBe('o preço de R$ 1.800 em 10x, que você disse.');
    expect(label(said, 'Atenção')).toBe('10x de R$ 180 é sem juros. Confirme as parcelas com a loja.');
    expect(label(said, 'Estimativa')).toBe('pior mês e volta ao azul, se você continuar gastando como agora. Vale o saldo no fim de cada mês.');
    const example = purchaseNotes(tvSimulation({}, { said: null }));
    expect(label(example, 'Fato')).toBe('o preço de R$ 1.800, que você disse.');
    expect(label(example, 'Exemplo')).toBe('10x sem juros. Confirme as parcelas com a loja.');
    expect(purchaseRows(tvSimulation({}, { said: null }))[1]?.note).toBe('exemplo sem juros');
  });
  it('interest that was said is a fact, and there is nothing to warn about', () => {
    const notes = purchaseNotes(tvSimulation({ rate: ppm(20_000) }));
    expect(label(notes, 'Fato')).toBe('o preço de R$ 1.800 em 10x, com juros de 2% ao mês, que você disse.');
    expect(label(notes, 'Atenção')).toBeUndefined();
  });
  it('interest without a number of installments is never called interest-free', () => {
    const notes = purchaseNotes(tvSimulation({ rate: ppm(20_000) }, { said: null }));
    expect(label(notes, 'Fato')).toBe('o preço de R$ 1.800, com juros de 2% ao mês, que você disse.');
    expect(label(notes, 'Exemplo')).toBe('10x de R$ 200,39, com juros de 2% ao mês. Confirme as parcelas com a loja.');
  });
  it('a payment after the last month is said to be out of the comparison, and does not count as harmless', () => {
    const late = tvSimulation({ laterDate: civilDate('2028-06-10') });
    expect(purchaseRows(late).at(-1)).toMatchObject({ worst: { months: 'fora desta conta', amount: null }, back: 'o pagamento cai depois de dezembro' });
    expect(purchaseLead(late)).toMatch(/^Em todas as opções/);
  });
  it('says when the installments go on after the last month', () => {
    expect(label(purchaseNotes(tvSimulation({ nInstallments: 48 }, { said: { nInstallments: 48 } })), 'Depois')).toBe('as parcelas vão até janeiro de 2031, além desta conta.');
    expect(label(purchaseNotes(tvSimulation()), 'Depois')).toBeUndefined();
  });
  it('from the account, below zero at once is said even when the month ends above it', () => {
    const dip = tvSimulation({ amount: reais(11000), nInstallments: 1, laterDate: null, paymentMethod: { accountId: 'cc' } }, { paidWith: 'account', said: null }, withBalance(10000));
    expect(purchaseRows(dip)[1]?.back).toMatch(/^fica negativo na hora; volta: /);
    expect(purchaseLead(dip)).toMatch(/^Agora, deixa o saldo negativo\. Em setembro, nenhum mês fica negativo\./);
  });
  it('says when it fits in no month', () => {
    expect(label(purchaseNotes(tvSimulation({ amount: reais(50000), laterDate: null })), 'Mais tarde')).toBe('à vista, essa compra não cabe em nenhum mês até dezembro sem faltar dinheiro.');
  });
  it('says the same in text, for when the table is gone', () => {
    const text = purchaseText(tvSimulation());
    expect(text).toContain('10x de R$ 180, agora: pior mês abril e maio, −R$ 1.858. Volta ao azul: agosto.');
    expect(text).toContain('À vista no cartão em setembro: nenhum mês negativo piora. Volta ao azul: julho. Outubro termina com R$ 2.762.');
    expect(text).toContain('Estimativa:');
  });
});
