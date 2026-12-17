import { describe, expect, it } from 'vitest';
import { RelogioSaoPaulo } from '@/server/infra/relogio-sao-paulo';

const relogioEm = (iso: string) => new RelogioSaoPaulo(() => new Date(iso));

describe('RelogioSaoPaulo', () => {
  it('02:30 UTC de 01/01/2027 ainda é 31/12/2026 em São Paulo', () => {
    expect(relogioEm('2027-01-01T02:30:00Z').hoje()).toBe('2026-12-31');
  });
  it('03:00 UTC já é o dia seguinte em São Paulo (UTC−3)', () => {
    expect(relogioEm('2027-01-01T03:00:00Z').hoje()).toBe('2027-01-01');
  });
  it('meio-dia UTC fica no mesmo dia', () => {
    expect(relogioEm('2027-06-15T12:00:00Z').hoje()).toBe('2027-06-15');
  });
  it('agora() devolve o instante da fonte', () => {
    expect(relogioEm('2027-06-15T12:00:00Z').agora().toISOString()).toBe('2027-06-15T12:00:00.000Z');
  });
  it('o relógio padrão devolve uma data civil válida', () => {
    expect(new RelogioSaoPaulo().hoje()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
