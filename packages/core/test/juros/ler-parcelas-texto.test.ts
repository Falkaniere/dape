import { describe, expect, it } from 'vitest';
import { lerParcelasTexto } from '../../src/juros/ler-parcelas-texto.js';

describe('lerParcelasTexto', () => {
  it.each([
    ['10x', 10],
    ['10 vezes', 10],
    ['em 10', 10],
    ['10X', 10],
    ['à vista', 1],
    ['a vista', 1],
    ['1x', 1],
    ['120x', 120],
    ['12 parcelas', 12],
  ])('%s → %i', (t, v) => expect(lerParcelasTexto(t)).toEqual({ ok: true, valor: v }));
  it.each(['0x', '1000x', '121x', '', 'várias', '1,5x', '-3x'])('%j é inválido', (t) =>
    expect(lerParcelasTexto(t)).toEqual({ ok: false, erro: 'invalido' }));
});
