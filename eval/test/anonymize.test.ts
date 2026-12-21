import { describe, expect, it } from 'vitest';
import { anonymize } from '../../scripts/anonymize';

const options = { names: ['Maria Souza', 'Maria'], offsetDays: 30, referenceYear: 2027 };
const Statement = `Titular: MARIA SOUZA  CPF 123.456.789-09
05/01 SUPERMERCADO DO ZE 84,90
07/01 UBER *TRIP 23,40
10/01/2027 SUPERMERCADO DO ZE 120,00 D
Contato: maria@gmail.com`;

describe('anonymize', () => {
  const output = anonymize(Statement, options);

  it('swaps names of people and documents', () => {
    expect(output).not.toMatch(/maria|souza/i);
    expect(output).toContain('Pessoa 1');
    expect(output).not.toContain('123.456.789-09');
    expect(output).not.toContain('gmail');
  });

  it('swaps merchants consistently (the same name becomes the same nickname)', () => {
    expect(output).not.toMatch(/SUPERMERCADO|UBER/);
    const lines = output.split('\n');
    expect(lines[1]).toContain('ESTABELECIMENTO 01');
    expect(lines[2]).toContain('ESTABELECIMENTO 02');
    expect(lines[3]).toContain('ESTABELECIMENTO 01');
  });

  it('shifts the dates by the same number of days, including across the month', () => {
    expect(output).toContain('04/02 ESTABELECIMENTO 01');
    expect(output).toContain('06/02 ESTABELECIMENTO 02');
    expect(output).toContain('09/02/2027 ESTABELECIMENTO 01');
  });

  it('keeps the values and the structure of the lines', () => {
    expect(output).toContain('84,90');
    expect(output).toContain('23,40');
    expect(output).toContain('120,00 D');
    expect(output.split('\n')).toHaveLength(Statement.split('\n').length);
  });

  it('ISO dates also shift; the sum of the values is the same', () => {
    expect(anonymize('vence em 2027-01-10', options)).toBe('vence em 2027-02-09');
    const sum = (t: string) => [...t.matchAll(/\d+,\d{2}/g)].map((m) => Number(m[0].replace(',', '.'))).reduce((a, b) => a + b, 0);
    expect(sum(output)).toBeCloseTo(sum(Statement));
  });
});
