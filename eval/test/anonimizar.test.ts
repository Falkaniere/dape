import { describe, expect, it } from 'vitest';
import { anonimizar } from '../../scripts/anonimizar';

const opcoes = { nomes: ['Maria Souza', 'Maria'], deslocamentoDias: 30, anoDeReferencia: 2027 };
const EXTRATO = `Titular: MARIA SOUZA  CPF 123.456.789-09
05/01 SUPERMERCADO DO ZE 84,90
07/01 UBER *TRIP 23,40
10/01/2027 SUPERMERCADO DO ZE 120,00 D
Contato: maria@gmail.com`;

describe('anonimizar', () => {
  const saida = anonimizar(EXTRATO, opcoes);

  it('troca nomes de pessoas e documentos', () => {
    expect(saida).not.toMatch(/maria|souza/i);
    expect(saida).toContain('Pessoa 1');
    expect(saida).not.toContain('123.456.789-09');
    expect(saida).not.toContain('gmail');
  });

  it('troca estabelecimentos de forma consistente (o mesmo nome vira o mesmo apelido)', () => {
    expect(saida).not.toMatch(/SUPERMERCADO|UBER/);
    const linhas = saida.split('\n');
    expect(linhas[1]).toContain('ESTABELECIMENTO 01');
    expect(linhas[2]).toContain('ESTABELECIMENTO 02');
    expect(linhas[3]).toContain('ESTABELECIMENTO 01');
  });

  it('desloca as datas pelo mesmo número de dias, inclusive virando o mês', () => {
    expect(saida).toContain('04/02 ESTABELECIMENTO 01');
    expect(saida).toContain('06/02 ESTABELECIMENTO 02');
    expect(saida).toContain('09/02/2027 ESTABELECIMENTO 01');
  });

  it('mantém os valores e a estrutura das linhas', () => {
    expect(saida).toContain('84,90');
    expect(saida).toContain('23,40');
    expect(saida).toContain('120,00 D');
    expect(saida.split('\n')).toHaveLength(EXTRATO.split('\n').length);
  });

  it('datas ISO também deslocam; a soma dos valores é a mesma', () => {
    expect(anonimizar('vence em 2027-01-10', opcoes)).toBe('vence em 2027-02-09');
    const soma = (t: string) => [...t.matchAll(/\d+,\d{2}/g)].map((m) => Number(m[0].replace(',', '.'))).reduce((a, b) => a + b, 0);
    expect(soma(saida)).toBeCloseTo(soma(EXTRATO));
  });
});
