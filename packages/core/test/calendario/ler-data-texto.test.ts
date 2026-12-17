import { describe, expect, it } from 'vitest';
import { dataCivil } from '../../src/tipos/marcas.js';
import { lerDataTexto } from '../../src/calendario/ler-data-texto.js';

const hoje = dataCivil('2027-01-05');
const ler = (t: string, p: 'passado' | 'futuro' = 'passado', h = hoje) => lerDataTexto(t, h, p);
const ok = (s: string) => ({ ok: true, valor: s });

describe('lerDataTexto (hoje = 2027-01-05)', () => {
  it('hoje / ontem / anteontem / amanhã', () => {
    expect(ler('hoje')).toEqual(ok('2027-01-05'));
    expect(ler('ontem')).toEqual(ok('2027-01-04'));
    expect(ler('anteontem')).toEqual(ok('2027-01-03'));
    expect(ler('amanhã')).toEqual(ok('2027-01-06'));
    expect(ler('Amanha')).toEqual(ok('2027-01-06'));
  });
  it('dd/mm no passado: ocorrência anterior mais próxima', () => {
    expect(ler('28/12')).toEqual(ok('2026-12-28'));
    expect(ler('10/01')).toEqual(ok('2026-01-10'));
  });
  it('dd/mm no futuro', () => expect(ler('10/01', 'futuro')).toEqual(ok('2027-01-10')));
  it('conta hoje nas duas direções', () => {
    expect(ler('05/01')).toEqual(ok('2027-01-05'));
    expect(ler('05/01', 'futuro')).toEqual(ok('2027-01-05'));
  });
  it('dd/mm/aa e dd/mm/aaaa', () => {
    expect(ler('15/03/26')).toEqual(ok('2026-03-15'));
    expect(ler('15/03/2025')).toEqual(ok('2025-03-15'));
  });
  it('dia d', () => {
    expect(ler('dia 3')).toEqual(ok('2027-01-03'));
    expect(ler('dia 3', 'futuro')).toEqual(ok('2027-02-03'));
    expect(ler('dia 20')).toEqual(ok('2026-12-20'));
  });
  it('dia 31 pula meses sem esse dia', () => {
    expect(ler('dia 31', 'passado', dataCivil('2027-03-05'))).toEqual(ok('2027-01-31'));
  });
  it('29/02 sem ano acha o último bissexto', () => {
    expect(ler('29/02')).toEqual(ok('2024-02-29'));
    expect(ler('29/02', 'futuro')).toEqual(ok('2028-02-29'));
  });
  it('datas inexistentes são inválidas', () => {
    expect(ler('31/02')).toEqual({ ok: false, erro: 'invalido' });
    expect(ler('29/02/2027')).toEqual({ ok: false, erro: 'invalido' });
    expect(ler('32/01')).toEqual({ ok: false, erro: 'invalido' });
    expect(ler('10/13')).toEqual({ ok: false, erro: 'invalido' });
    expect(ler('dia 0')).toEqual({ ok: false, erro: 'invalido' });
    expect(ler('dia 32')).toEqual({ ok: false, erro: 'invalido' });
  });
  it('texto livre é inválido (o app pergunta)', () => {
    expect(ler('semana passada')).toEqual({ ok: false, erro: 'invalido' });
    expect(ler('')).toEqual({ ok: false, erro: 'invalido' });
  });
  it('número solto é ambíguo', () => expect(ler('3')).toEqual({ ok: false, erro: 'ambiguo' }));
});
