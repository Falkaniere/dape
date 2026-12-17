import { describe, expect, it } from 'vitest';
import { gerarFatura, gerarTodas } from '../gerar-faturas';
import { pdfDeTexto } from '../pdf-minimo';

describe('pdfDeTexto', () => {
  it('gera um PDF válido: cabeçalho, objetos, xref com offsets corretos e %%EOF', () => {
    const pdf = pdfDeTexto(['Linha (com) parênteses \\ e acento: ação']);
    const texto = pdf.toString('latin1');
    expect(texto.startsWith('%PDF-1.4')).toBe(true);
    expect(texto.trimEnd().endsWith('%%EOF')).toBe(true);
    const inicioXref = Number(/startxref\n(\d+)/.exec(texto)?.[1]);
    expect(texto.slice(inicioXref, inicioXref + 4)).toBe('xref');
    const offsets = [...texto.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(texto.slice(o, o + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
    expect(texto).toContain('Linha \\(com\\) parênteses \\\\ e acento: ação');
  });
});

describe('faturas sintéticas', () => {
  it('são determinísticas', () => {
    expect(gerarFatura('itau', 2)).toEqual(gerarFatura('itau', 2));
  });

  it('cobrem os três layouts, com nomes únicos', () => {
    const todas = gerarTodas();
    expect(new Set(todas.map((f) => f.layout))).toEqual(new Set(['itau', 'nubank', 'generico']));
    expect(new Set(todas.map((f) => f.nome)).size).toBe(todas.length);
  });

  it('o total esperado é a soma das linhas esperadas e aparece no texto do PDF', () => {
    for (const f of gerarTodas()) {
      expect(f.esperado.totalCentavos).toBe(f.esperado.linhas.reduce((s, l) => s + l.centavos, 0));
      expect(f.linhasDoPdf.join('\n')).toContain(f.esperado.vencimento);
      expect(f.linhasDoPdf.length).toBeGreaterThan(f.esperado.linhas.length);
    }
  });
});
