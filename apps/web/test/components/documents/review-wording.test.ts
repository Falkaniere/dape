import { describe, expect, it } from 'vitest';
import { cents, civilDate, referenceMonth } from '@dape/core';
import { differenceInWords, duplicateInWords, itemDetail, registeredInWords, reviewTitle, totalLabel, visibleItems } from '@/components/documents/review-wording';
import { reviewBatch, reviewItem } from '../../fixtures/review-batch';

describe('reviewTitle', () => {
  it('says how many lines and which statement', () => {
    expect(reviewTitle(reviewBatch({ statementMonth: referenceMonth('2026-12'), items: Array.from({ length: 44 }, () => reviewItem()) }))).toBe('Li 44 linhas da fatura de dezembro');
    expect(reviewTitle(reviewBatch({ statementMonth: null, items: [reviewItem()] }))).toBe('Li 1 linha do documento');
    expect(reviewTitle(reviewBatch({ statementMonth: null, source: 'spreadsheet' }))).toBe('Li 5 linhas da planilha');
  });
});

describe('itemDetail and duplicateInWords', () => {
  it('writes the day and the installment', () => {
    expect(itemDetail(reviewItem())).toBe('18 dez');
    expect(itemDetail(reviewItem({ installment: { number: 3, total: 10 } }))).toBe('18 dez, parcela 3 de 10');
    expect(itemDetail(reviewItem({ date: null }))).toBe('');
  });
  it('says why it may be a duplicate', () => {
    expect(duplicateInWords({ type: 'same_document' })).toBe('Possível repetição: mesmo valor, mesmo dia');
    expect(duplicateInWords({ type: 'recorded', recordedAs: 't1|', similar: { description: 'Feira', date: civilDate('2026-12-20') } })).toBe('Possível repetição: parece com “Feira”, de 20 dez, que já está no app');
    expect(duplicateInWords({ type: 'recorded', recordedAs: 't1|', similar: null })).toBe('Possível repetição: já há um lançamento parecido no app');
  });
});

describe('differenceInWords', () => {
  it('missing in the app, or more than the document', () => {
    expect(differenceInWords(cents(4700), cents(0))).toEqual({ title: 'Pendência de R$ 47,00.', text: 'O app não ajusta números para fechar a conta. Pode ser uma linha que não li, uma tarifa ou juros.' });
    expect(differenceInWords(cents(-4700), cents(0)).text).toBe('As linhas somam mais que o total. O app não ajusta números para fechar a conta. Pode ser um estorno que o app não desconta ou uma linha repetida.');
  });
  it('is explained when it is exactly what was unchecked', () => {
    expect(differenceInWords(cents(1850), cents(1850)).text).toBe('É o que está nas linhas desmarcadas: o documento cobra, mas elas não vão para o app. O app não ajusta números para fechar a conta.');
  });
});

it('names the total after where it is', () => {
  expect(totalLabel(reviewBatch())).toBe('Total da fatura no PDF');
  expect(totalLabel(reviewBatch({ source: 'photo' }))).toBe('Total da fatura na foto');
  expect(totalLabel(reviewBatch({ statementMonth: null }))).toBe('Total do documento');
});

it('starts with 5 lines, and never hides one that needs attention', () => {
  const items = Array.from({ length: 12 }, (_, i) => reviewItem({ proposalId: `p${i}`, ...(i === 9 && { duplicate: { type: 'same_document' as const } }), ...(i === 11 && { status: 'needs_data' as const }) }));
  expect(visibleItems(items).map((i) => i.proposalId)).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p9', 'p11']);
});

describe('registeredInWords', () => {
  const salary = { kind: 'income' as const, id: 's', name: 'Salário', reference_month: referenceMonth('2027-02'), amount: cents(300000), due_at: civilDate('2027-02-05') };
  it('asks about the income, with or without a name', () => {
    expect(registeredInWords(salary)).toBe('É Salário, a renda de R$ 3.000 que você cadastrou para 5 de fevereiro?');
    expect(registeredInWords({ ...salary, name: null })).toBe('É a renda de R$ 3.000 que você cadastrou para 5 de fevereiro?');
  });
  it('a line with a question is never behind a button', () => {
    const items = Array.from({ length: 9 }, (_, i) => reviewItem({ proposalId: `p${i}`, registered: i === 7 ? salary : null }));
    expect(visibleItems(items).map((i) => i.proposalId)).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p7']);
  });
});
