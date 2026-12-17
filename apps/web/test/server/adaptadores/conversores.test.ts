import { describe, expect, it } from 'vitest';
import {
  paraCentavos, paraCentavosOuNulo, paraCompetencia, paraCompetenciaOuNula, paraData, paraDataOuNula, paraPpmOuNulo,
} from '@/server/adaptadores/db/conversores';

describe('conversores do banco', () => {
  it('bigint → Centavos', () => {
    expect(paraCentavos(8490n)).toBe(8490);
    expect(paraCentavos(-5n)).toBe(-5);
  });
  it('recusa bigint fora do inteiro seguro (nunca arredonda em silêncio)', () => {
    expect(() => paraCentavos(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toThrow();
    expect(() => paraCentavos(BigInt(Number.MIN_SAFE_INTEGER) - 1n)).toThrow();
  });
  it('nulos passam como nulos', () => {
    expect(paraCentavosOuNulo(null)).toBeNull();
    expect(paraDataOuNula(null)).toBeNull();
    expect(paraCompetenciaOuNula(null)).toBeNull();
    expect(paraPpmOuNulo(null)).toBeNull();
  });
  it('valores presentes são convertidos', () => {
    expect(paraCentavosOuNulo(10n)).toBe(10);
    expect(paraDataOuNula('2027-02-28')).toBe('2027-02-28');
    expect(paraPpmOuNulo(145000)).toBe(145000);
  });
  it('data civil inválida lança', () => expect(() => paraData('2027-02-30')).toThrow());
  it('date do dia 1 vira competência', () => {
    expect(paraCompetencia('2027-03-01')).toBe('2027-03');
    expect(paraCompetenciaOuNula('2027-03-01')).toBe('2027-03');
  });
});
