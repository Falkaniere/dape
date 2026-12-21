import { describe, expect, it } from 'vitest';
import { writePdf } from '@/client/pdf/write-pdf';

const text = (b: Uint8Array) => new TextDecoder('latin1').decode(b);

describe('writePdf', () => {
  const pdf = writePdf([
    { width: 595, height: 842, items: [{ x: 10, y: 20, size: 12, text: 'Olá (mundo) \\ ação' }] },
    { width: 100, height: 100, items: [] },
  ]);

  it('valid structure: header, 2 pages, xref with correct offsets and %%EOF', () => {
    const t = text(pdf);
    expect(t.startsWith('%PDF-1.4')).toBe(true);
    expect(t).toContain('/Count 2');
    expect(t.trimEnd().endsWith('%%EOF')).toBe(true);
    const start = Number(/startxref\n(\d+)/.exec(t)?.[1]);
    expect(t.slice(start, start + 4)).toBe('xref');
    [...t.matchAll(/^(\d{10}) 00000 n $/gm)].forEach((m, i) => expect(t.slice(Number(m[1]), Number(m[1]) + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
  });

  it('escapes parentheses and backslash; Latin-1 preserved; outside it becomes "?"', () => {
    expect(text(pdf)).toContain('(Olá \\(mundo\\) \\\\ ação) Tj');
    expect(text(writePdf([{ width: 1, height: 1, items: [{ x: 0, y: 0, size: 1, text: '€' }] }]))).toContain('(?) Tj');
  });

  it('non-finite values do not break the PDF', () => {
    expect(text(writePdf([{ width: 1, height: 1, items: [{ x: NaN, y: Infinity, size: 1, text: 'a' }] }]))).toContain('Tm (a) Tj');
  });
});
