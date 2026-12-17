import { describe, expect, it } from 'vitest';
import { escreverPdf } from '@/cliente/pdf/escrever-pdf';

const texto = (b: Uint8Array) => new TextDecoder('latin1').decode(b);

describe('escreverPdf', () => {
  const pdf = escreverPdf([
    { largura: 595, altura: 842, itens: [{ x: 10, y: 20, tamanho: 12, texto: 'Olá (mundo) \\ ação' }] },
    { largura: 100, altura: 100, itens: [] },
  ]);

  it('estrutura válida: cabeçalho, 2 páginas, xref com offsets certos e %%EOF', () => {
    const t = texto(pdf);
    expect(t.startsWith('%PDF-1.4')).toBe(true);
    expect(t).toContain('/Count 2');
    expect(t.trimEnd().endsWith('%%EOF')).toBe(true);
    const inicio = Number(/startxref\n(\d+)/.exec(t)?.[1]);
    expect(t.slice(inicio, inicio + 4)).toBe('xref');
    [...t.matchAll(/^(\d{10}) 00000 n $/gm)].forEach((m, i) => expect(t.slice(Number(m[1]), Number(m[1]) + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
  });

  it('escapa parênteses e barra; Latin-1 preservado; fora dele vira "?"', () => {
    expect(texto(pdf)).toContain('(Olá \\(mundo\\) \\\\ ação) Tj');
    expect(texto(escreverPdf([{ largura: 1, altura: 1, itens: [{ x: 0, y: 0, tamanho: 1, texto: '€' }] }]))).toContain('(?) Tj');
  });

  it('valores não finitos não quebram o PDF', () => {
    expect(texto(escreverPdf([{ largura: 1, altura: 1, itens: [{ x: NaN, y: Infinity, tamanho: 1, texto: 'a' }] }]))).toContain('Tm (a) Tj');
  });
});
