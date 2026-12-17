import { describe, expect, it } from 'vitest';
import { dataCivil } from '../../src/tipos/marcas.js';
import { feriadosBancariosNacionais, pascoa } from '../../src/calendario/feriados.js';

describe('pascoa', () => {
  it('2026', () => expect(pascoa(2026)).toBe('2026-04-05'));
  it('2027', () => expect(pascoa(2027)).toBe('2027-03-28'));
  it('2028', () => expect(pascoa(2028)).toBe('2028-04-16'));
});

describe('feriadosBancariosNacionais', () => {
  const f = feriadosBancariosNacionais(2027);
  it.each(['2027-02-08', '2027-02-09', '2027-03-26', '2027-05-27', '2027-11-20', '2027-01-01', '2027-04-21', '2027-12-25'])(
    'contém %s',
    (s) => expect(f.has(dataCivil(s))).toBe(true),
  );
  it('tem 13 datas (12 feriados, Carnaval em 2 dias)', () => expect(f.size).toBe(13));
  it('não contém dia comum', () => expect(f.has(dataCivil('2027-03-10'))).toBe(false));
});
