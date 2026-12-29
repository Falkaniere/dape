import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { isXlsx, readXlsx } from '@/server/spreadsheet/read-xlsx';

const sheet = (rows: string) => `<?xml version="1.0"?><worksheet><sheetData>${rows}</sheetData></worksheet>`;
const file = (files: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));

describe('readXlsx', () => {
  const bytes = file({
    '[Content_Types].xml': '<Types/>',
    'xl/sharedStrings.xml': '<sst><si><t>Data</t></si><si><r><t>Pão </t></r><r><t>&amp; Cia</t></r></si></sst>',
    'xl/worksheets/sheet1.xml': sheet('<row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Valor</t></is></c></row><row r="3"><c r="A3" s="2"><v>46378</v></c><c r="B3" t="s"><v>1</v></c><c r="C3"><v>18.5</v></c><c r="D3"/></row>'),
  });

  it('puts every cell in its column, with shared and inline texts', () => {
    expect(readXlsx(bytes)).toEqual([['Data', '', 'Valor'], ['46378', 'Pão & Cia', '18.5000', '']]);
  });

  it('some programs leave out the address of the cell', () => {
    expect(readXlsx(file({ 'xl/worksheets/sheet1.xml': sheet('<row><c><v>1</v></c><c t="str"><v>x</v></c></row>') }))).toEqual([['1', 'x']]);
  });

  it('a number is never taken for a text with a thousands separator; prefixed tags are read too', () => {
    expect(readXlsx(file({ 'xl/worksheets/sheet1.xml': '<x:worksheet><x:row><x:c><x:v>12.345</x:v></x:c><x:c t="str"><x:v>12.345</x:v></x:c></x:row></x:worksheet>' }))).toEqual([['12.3450', '12.345']]);
  });

  it('tags that never close do not hold the server', () => {
    const start = performance.now();
    for (const tag of ['<row>', '<row', '<c>', '<row><c>']) readXlsx(file({ 'xl/worksheets/sheet1.xml': tag.repeat(1_000_000) }));
    readXlsx(file({ 'xl/sharedStrings.xml': '<si>'.repeat(1_000_000), 'xl/worksheets/sheet1.xml': sheet('') }));
    expect(performance.now() - start).toBeLessThan(15_000);
  }, 20_000);

  it('refuses the 1904 calendar instead of reading every date four years off', () => {
    expect(() => readXlsx(file({ 'xl/workbook.xml': '<workbook><workbookPr date1904="1"/></workbook>', 'xl/worksheets/sheet1.xml': sheet('') }))).toThrow();
  });

  it('is recognized by what is inside the zip', () => {
    expect(isXlsx(bytes)).toBe(true);
    expect(isXlsx(file({ 'word/document.xml': '<w/>' }))).toBe(false);
    expect(isXlsx(new Uint8Array([0x50, 0x4b, 3, 4, 9, 9]))).toBe(false);
  });

  it('refuses a sheet that grows too much when opened', () => {
    expect(() => readXlsx(file({ 'xl/worksheets/sheet1.xml': 'a'.repeat(11 * 1024 * 1024) }))).toThrow();
  });
});
