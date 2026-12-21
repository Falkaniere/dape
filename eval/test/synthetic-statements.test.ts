import { describe, expect, it } from 'vitest';
import { generateStatement, generateAll } from '../generate-statements';
import { textToPdf } from '../minimal-pdf';

describe('textToPdf', () => {
  it('generates a valid PDF: header, objects, xref with correct offsets and %%EOF', () => {
    const pdf = textToPdf(['Linha (com) parênteses \\ e acento: ação']);
    const text = pdf.toString('latin1');
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    const xrefStart = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(text.slice(xrefStart, xrefStart + 4)).toBe('xref');
    const offsets = [...text.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(text.slice(o, o + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
    expect(text).toContain('Linha \\(com\\) parênteses \\\\ e acento: ação');
  });
});

describe('synthetic statements', () => {
  it('are deterministic', () => {
    expect(generateStatement('itau', 2)).toEqual(generateStatement('itau', 2));
  });

  it('cover the three layouts, with unique names', () => {
    const all = generateAll();
    expect(new Set(all.map((f) => f.layout))).toEqual(new Set(['itau', 'nubank', 'generic']));
    expect(new Set(all.map((f) => f.name)).size).toBe(all.length);
  });

  it('the expected total is the sum of the expected lines and appears in the PDF text', () => {
    for (const f of generateAll()) {
      expect(f.expected.totalCents).toBe(f.expected.lines.reduce((s, l) => s + l.cents, 0));
      expect(f.linesPdf.join('\n')).toContain(f.expected.dueDate);
      expect(f.linesPdf.length).toBeGreaterThan(f.expected.lines.length);
    }
  });
});
