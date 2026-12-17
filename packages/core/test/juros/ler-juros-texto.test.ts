import { describe, expect, it } from 'vitest';
import { lerJurosTexto } from '../../src/juros/ler-juros-texto.js';

describe('lerJurosTexto', () => {
  it('sem juros', () => expect(lerJurosTexto('sem juros')).toEqual({ ok: true, valor: null }));
  it.each([
    ['2% ao mês', 20000],
    ['2% a.m.', 20000],
    ['2 por cento ao mês', 20000],
    ['2,5% a.m.', 25000],
    ['14,5% ao mes', 145000],
    ['1,99% a.m', 19900],
    ['2% mensal', 20000],
  ])('%s → %i ppm', (t, v) => expect(lerJurosTexto(t)).toEqual({ ok: true, valor: v }));
  it('0% equivale a sem juros', () => expect(lerJurosTexto('0% ao mês')).toEqual({ ok: true, valor: null }));
  it.each(['12% ao ano', '12% a.a.', '1% anual'])('%s: período não suportado', (t) =>
    expect(lerJurosTexto(t)).toEqual({ ok: false, erro: 'periodo_nao_suportado' }));
  it.each(['', 'muito', '2%', 'abc% ao mês', '2,12345% ao mês'])('%j é inválido', (t) =>
    expect(lerJurosTexto(t)).toEqual({ ok: false, erro: 'invalido' }));
});
