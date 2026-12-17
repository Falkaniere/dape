import { describe, expect, it } from 'vitest';
import { rotearModelo } from '../../../../src/server/adaptadores/ia/roteador-modelo';

describe('rotearModelo', () => {
  it('texto → Haiku, esforço low, 30 s, sem fallback', () => {
    expect(rotearModelo('texto')).toEqual({
      modelo: 'claude-haiku-5-5',
      effort: 'low',
      timeoutMs: 30_000,
      usarFallback: false,
    });
  });

  it('anexo → Sonnet, esforço medium, 120 s, com fallback default', () => {
    expect(rotearModelo('anexo')).toEqual({
      modelo: 'claude-sonnet-5-5',
      effort: 'medium',
      timeoutMs: 120_000,
      usarFallback: true,
    });
  });

  it('effort é configurável por rota', () => {
    expect(rotearModelo('texto', { texto: 'medium' }).effort).toBe('medium');
    expect(rotearModelo('anexo', { texto: 'high' }).effort).toBe('medium');
  });
});
