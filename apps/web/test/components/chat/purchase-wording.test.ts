import { describe, expect, it } from 'vitest';
import { ppm } from '@dape/core';
import { purchaseLead, purchaseNotes, purchaseRows, purchaseText } from '@/components/chat/purchase-wording';
import { reais } from '../../fixtures/now-snapshot';
import { tvSimulation, withBalance } from '../../fixtures/purchase-simulation';

const label = (notes: { label: string; text: string }[], name: string) => notes.find((n) => n.label === name)?.text;

describe('purchase wording', () => {
  it('the rows of the approved screen, with the tie of April and May', () => {
    expect(purchaseRows(tvSimulation())).toEqual([
      { how: 'Sem a compra', note: 'para comparar', worst: { months: 'abril', amount: '−R$ 1.318', negative: true }, back: 'julho' },
      { how: '10x de R$ 180, agora', note: null, worst: { months: 'abril e maio', amount: '−R$ 1.858', negative: true }, back: 'agosto' },
      { how: 'À vista no cartão, agora', note: null, worst: { months: 'abril', amount: '−R$ 3.118', negative: true }, back: 'agosto' },
      { how: 'À vista no cartão em setembro', note: null, worst: { months: 'nenhum mês negativo piora', amount: null, negative: false }, back: 'julho, e outubro termina com R$ 2.762' },
    ]);
  });
  it('a date found by the app is said to be the first month in which it fits', () => {
    expect(purchaseRows(tvSimulation({ laterDate: null })).at(-1)).toMatchObject({ how: 'À vista no cartão em julho', note: 'primeiro mês em que cabe', back: 'julho, e agosto termina com R$ 146' });
  });
  it('leads with what happens to the balance, never with yes or no', () => {
    expect(purchaseLead(tvSimulation())).toBe('Depende de como e quando. Sem a compra, seu saldo já fica negativo de fevereiro a junho.');
    expect(purchaseLead(tvSimulation({ laterDate: null }, {}, withBalance(10000)))).toBe('Nenhuma opção deixa um mês negativo nem piora um que já é. Sem a compra, seu saldo não fica negativo até dezembro.');
    expect(purchaseLead(tvSimulation({ amount: reais(50000), laterDate: null }))).toMatch(/^Em todas as opções, algum mês fica negativo ou pior do que já estava\./);
  });
  it('separates what the user said, what is an example and what is estimated', () => {
    const said = purchaseNotes(tvSimulation());
    expect(label(said, 'Fato')).toBe('preço de R$ 1.800 em 10x, como você disse.');
    expect(label(said, 'Atenção')).toBe('10x de R$ 180 é sem juros. Confirme as parcelas com a loja.');
    expect(label(said, 'Estimativa')).toBe('pior mês e volta ao azul, se você continuar gastando como agora.');
    const example = purchaseNotes(tvSimulation({}, { said: null }));
    expect(label(example, 'Fato')).toBe('preço de R$ 1.800, como você disse.');
    expect(label(example, 'Exemplo')).toBe('10x de R$ 180 é sem juros. Confirme as parcelas com a loja.');
  });
  it('interest that was said is a fact, and there is nothing to warn about', () => {
    const notes = purchaseNotes(tvSimulation({ rate: ppm(20_000) }, { said: { nInstallments: 10, rate: ppm(20_000) } }));
    expect(label(notes, 'Fato')).toBe('preço de R$ 1.800 em 10x, com juros de 2% ao mês, como você disse.');
    expect(label(notes, 'Atenção')).toBeUndefined();
  });
  it('says when it fits in no month', () => {
    expect(label(purchaseNotes(tvSimulation({ amount: reais(50000), laterDate: null })), 'Mais tarde')).toBe('à vista, essa compra não cabe em nenhum mês até dezembro sem faltar dinheiro.');
  });
  it('says the same in text, for when the table is gone', () => {
    const text = purchaseText(tvSimulation());
    expect(text).toContain('10x de R$ 180, agora: pior mês abril e maio, −R$ 1.858. Volta ao azul: agosto.');
    expect(text).toContain('À vista no cartão em setembro: nenhum mês negativo piora.');
    expect(text).toContain('Estimativa:');
  });
});
