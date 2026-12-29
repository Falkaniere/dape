import { describe, expect, it } from 'vitest';
import { isCsv, readCsv } from '@/server/spreadsheet/read-csv';

const utf8 = (t: string) => new TextEncoder().encode(t);

describe('readCsv', () => {
  it('finds the separator, whatever the bank uses', () => {
    expect(readCsv(utf8('date,title,amount\n2026-12-22,Padaria,18.50\n'))).toEqual([['date', 'title', 'amount'], ['2026-12-22', 'Padaria', '18.50']]);
    expect(readCsv(utf8('Data;Descrição;Valor\r\n22/12/2026;Padaria, do Zé;18,50'))).toEqual([['Data', 'Descrição', 'Valor'], ['22/12/2026', 'Padaria, do Zé', '18,50']]);
    expect(readCsv(utf8('Data\tDescrição\tValor'))).toEqual([['Data', 'Descrição', 'Valor']]);
  });

  it('respects quotes, with the separator, quotes and line breaks inside', () => {
    expect(readCsv(utf8('a,b\n"1,50","diz ""oi""\nali"'))).toEqual([['a', 'b'], ['1,50', 'diz "oi"\nali']]);
  });

  it('drops the byte order mark and reads the old Windows encoding', () => {
    expect(readCsv(new Uint8Array([0xef, 0xbb, 0xbf, ...utf8('Data;Valor')]))[0]).toEqual(['Data', 'Valor']);
    expect(readCsv(new Uint8Array([...utf8('Descri'), 0xe7, 0xe3, ...utf8('o;Valor')]))[0]).toEqual(['Descrição', 'Valor']);
  });

  it('text with many commas before the header does not choose the separator', () => {
    const text = 'Banco, agência 1, conta 2\nRua A, 10, Centro, Cidade\nPeríodo: a, b\nCliente, x\nData;Valor\n01/12/2026;18,50\n02/12/2026;9';
    expect(readCsv(new TextEncoder().encode(text)).at(-2)).toEqual(['01/12/2026', '18,50']);
  });

  it('refuses a quote that never closes instead of losing the rows after it', () => {
    expect(() => readCsv(new TextEncoder().encode('Data;Descrição\n1;"Bar\n2;Luz'))).toThrow();
  });
});

describe('isCsv', () => {
  it('is text in columns; not a sentence, a page or binary', () => {
    expect(isCsv(utf8('a;b\n1;2'))).toBe(true);
    expect(isCsv(utf8('Olá, mundo'))).toBe(false);
    expect(isCsv(utf8('<html>\n<a,b>\n</html>,'))).toBe(false);
    expect(isCsv(new Uint8Array([0, 1, 2, 44, 10, 44]))).toBe(false);
  });
});
