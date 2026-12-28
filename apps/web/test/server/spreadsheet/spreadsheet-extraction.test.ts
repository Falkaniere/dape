import { describe, expect, it } from 'vitest';
import { MAX_SPREADSHEET_LINES, extractionFromRows, readSpreadsheet } from '@/server/spreadsheet/spreadsheet-extraction';
import type { Extraction } from '@/server/ai/extraction/extraction-schema';

const read = (rows: string[][], method: 'account' | 'card' = 'card'): Extraction => {
  const r = extractionFromRows(rows, method);
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
const lines = (e: Extraction) => e.lines.map((l) => [l.date_text, l.description, l.amount_text, l.direction, l.kind]);

describe('extractionFromRows: card', () => {
  it('Nubank: day first by year, decimal point, payment left out of the spending', () => {
    const e = read([['date', 'title', 'amount'], ['2026-12-22', 'Padaria', '18.50'], ['2026-12-10', 'Pagamento recebido', '-1234.56'], ['2026-12-12', 'Estorno Loja', '-30']]);
    expect(e).toMatchObject({ document_type: 'card_statement', total_text: null, due_date_text: null, warnings: [] });
    expect(lines(e)).toEqual([
      ['22/12/2026', 'Padaria', '18,50', 'debit', 'charge'], ['10/12/2026', 'Pagamento recebido', '1234,56', 'credit', 'payment'], ['12/12/2026', 'Estorno Loja', '30,00', 'credit', 'refund'],
    ]);
  });

  it('Inter and C6: text before the header, installment column, amount in reais and not in dollars', () => {
    const e = read([
      ['Fatura do cartão'], [],
      ['Data de Compra', 'Categoria', 'Descrição', 'Parcela', 'Valor (em US$)', 'Valor (em R$)'],
      ['05/11/2026', 'Casa', 'Loja', 'Parcela 3/10', '0', 'R$ 1.200,00'], ['06/11/2026', 'Casa', 'Mercado', 'Única', '0', '47,10'],
    ]);
    expect(e.lines.map((l) => [l.description, l.amount_text, l.installment_text])).toEqual([['Loja', '1200,00', 'Parcela 3/10'], ['Mercado', '47,10', null]]);
  });

  it('an installment written in the description is kept', () => {
    expect(read([['Data', 'Descrição', 'Valor'], ['05/11/2026', 'LOJA PARC 03/10', '100']]).lines[0]?.installment_text).toBe('LOJA PARC 03/10');
  });

  it('some banks write purchases as negative', () => {
    const e = read([['Data', 'Descrição', 'Valor'], ['01/12/2026', 'A', '-10'], ['02/12/2026', 'B', '-20'], ['03/12/2026', 'Estorno', '5'], ['04/12/2026', 'Pagamento de fatura', '100']]);
    expect(e.lines.map((l) => [l.direction, l.kind])).toEqual([['debit', 'charge'], ['debit', 'charge'], ['credit', 'refund'], ['credit', 'payment']]);
  });
});

describe('extractionFromRows: account', () => {
  it('negative is spending and positive is income', () => {
    const e = read([['Data', 'Valor', 'Identificador', 'Descrição'], ['01/12/2026', '-47.90', 'x', 'Pix enviado'], ['05/12/2026', '4400.00', 'y', 'Salário']], 'account');
    expect(e.document_type).toBe('account_bank_statement');
    expect(lines(e)).toEqual([['01/12/2026', 'Pix enviado', '47,90', 'debit', 'charge'], ['05/12/2026', 'Salário', '4400,00', 'credit', 'charge']]);
  });

  it('separate columns for what came in and what went out; the running balance is not a transaction', () => {
    const e = read([['Data Lançamento', 'Histórico', 'Entrada (R$)', 'Saída (R$)', 'Saldo'], ['01/12/2026', 'Luz', '', '150,00', '10'], ['02/12/2026', 'Pix', '20,00', '0,00', '30'], ['02/12/2026', 'Saldo do dia', '30,00', '', '30']], 'account');
    expect(lines(e)).toEqual([['01/12/2026', 'Luz', '150,00', 'debit', 'charge'], ['02/12/2026', 'Pix', '20,00', 'credit', 'charge']]);
  });
});

describe('extractionFromRows: which way the money went', () => {
  const directions = (rows: string[][], method: 'account' | 'card' = 'account') => read(rows, method).lines.map((l) => [l.description, l.amount_text, l.direction]);

  it.each(['D/C', 'Tipo', 'Natureza'])('a column that says it (%s)', (column) => {
    expect(directions([['Data', 'Histórico', 'Valor', column], ['01/12/2026', 'Padaria', '18,50', 'D'], ['02/12/2026', 'Salário', '4.400,00', 'Crédito']]))
      .toEqual([['Padaria', '18,50', 'debit'], ['Salário', '4400,00', 'credit']]);
  });

  it('a letter after the amount', () => {
    expect(directions([['Data', 'Histórico', 'Valor'], ['01/12/2026', 'Padaria', '18,50 D'], ['02/12/2026', 'Pix', '1.200,00C']])).toEqual([['Padaria', '18,50', 'debit'], ['Pix', '1200,00', 'credit']]);
  });

  it('on a card, "tipo: crédito" is how it was paid', () => {
    expect(directions([['Data', 'Descrição', 'Tipo', 'Valor'], ['01/12/2026', 'Padaria', 'Crédito', '18,50']], 'card')).toEqual([['Padaria', '18,50', 'debit']]);
  });

  it('an account without any sign is refused: everything would become income', () => {
    expect(extractionFromRows([['Data', 'Descrição', 'Valor'], ['01/12/2026', 'Padaria', '18,50']], 'account')).toEqual({ ok: false, error: 'direction' });
  });

  it('refunds do not vote on how the bank writes a purchase', () => {
    const e = read([['Data', 'Descrição', 'Valor'], ['01/12/2026', 'Loja', '100'], ['02/12/2026', 'Estorno A', '-10'], ['03/12/2026', 'Reembolso B', '-20'], ['04/12/2026', 'Inclusão de pagamento', '-50']]);
    expect(e.lines.map((l) => l.kind)).toEqual(['charge', 'refund', 'refund', 'payment']);
  });

  it('warns that a paid card statement may count twice', () => {
    expect(read([['Data', 'Descrição', 'Valor'], ['01/12/2026', 'Pagamento de fatura', '-100']], 'account').warnings[0]).toContain('contar duas vezes');
  });
});

describe('extractionFromRows: totals and balances', () => {
  it('a dated balance is not income, even with spaced letters', () => {
    const e = read([['Data', 'Histórico', 'Valor'], ['29/11/2026', 'Luz', '-150,00'], ['30/11/2026', 'S A L D O', '5981.50'], ['30/11/2026', 'Saldo anterior', '10,00']], 'account');
    expect(e.lines.map((l) => l.description)).toEqual(['Luz']);
  });

  it('the total of the statement is what the lines are checked against, not a purchase', () => {
    const e = read([['Data', 'Descrição', 'Valor'], ['01/11/2026', 'Loja', '100,00'], ['02/11/2026', 'Total Pass', '18,50'], ['10/11/2026', 'Subtotal', '100,00'], ['10/11/2026', 'Total da fatura', '118,50']]);
    expect(e.lines.map((l) => l.description)).toEqual(['Loja', 'Total Pass']);
    expect(e.total_text).toBe('118,50');
    expect(e.warnings).toEqual([]);
  });
});

describe('extractionFromRows: what can go wrong', () => {
  it('dates without separators, under a name with an underscore', () => {
    expect(read([['Conta', 'Data_Mov', 'Historico', 'Valor', 'Deb_Cred'], ['1', '20261103', 'Luz', '150.00', 'D']], 'account').lines).toMatchObject([{ date_text: '03/11/2026', direction: 'debit' }]);
  });

  it('Excel dates and amounts with noise in the last digits', () => {
    expect(lines(read([['Data', 'Descrição', 'Valor'], ['46378', 'Padaria', '18.500000000000004'], ['46378.75', 'Café', '1.1E1']]))).toEqual([
      ['22/12/2026', 'Padaria', '18,50', 'debit', 'charge'], ['22/12/2026', 'Café', '11,00', 'debit', 'charge'],
    ]);
  });

  it('never drops a line without saying so; an unreadable amount goes on to the review as written', () => {
    const e = read([['Data', 'Descrição', 'Valor'], ['22/12/2026', 'Padaria', '18,50'], ['', 'Outra coisa', '18,50'], ['', '', ''], ['22/12/2026', 'Uber', 'a combinar']]);
    expect(e.lines.map((l) => l.amount_text)).toEqual(['18,50', 'a combinar']);
    expect(e.warnings).toEqual(['1 linha da planilha ficou de fora: não tem data, descrição ou valor que eu consiga ler.']);
  });

  it.each([
    [[['Nome', 'Idade'], ['Ana', '3']], 'columns'],
    [[['Data', 'Descrição', 'Valor']], 'empty'],
    [[['Data', 'Descrição', 'Valor'], ...Array.from({ length: MAX_SPREADSHEET_LINES + 1 }, () => ['22/12/2026', 'x', '1'])], 'too_many'],
  ])('refuses what is not a statement (%#)', (rows, error) => {
    expect(extractionFromRows(rows, 'card')).toEqual({ ok: false, error });
  });
});

describe('readSpreadsheet', () => {
  it('opens the file by its content and never throws', () => {
    expect(readSpreadsheet(new TextEncoder().encode('Data;Descrição;Valor\n22/12/2026;Padaria;18,50'), 'card')).toMatchObject({ ok: true, value: { lines: [{ amount_text: '18,50' }] } });
    expect(readSpreadsheet(new TextEncoder().encode('oi'), 'card')).toEqual({ ok: false, error: 'columns' });
  });
});
