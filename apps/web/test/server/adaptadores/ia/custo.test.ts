import { describe, expect, it } from 'vitest';
import { calcularCustoMicroUsd } from '../../../../src/server/adaptadores/ia/custo';

describe('calcularCustoMicroUsd', () => {
  it('Haiku: 1000 in + 400 out + 2000 cache_read = 320 micro-US$', () => {
    const custo = calcularCustoMicroUsd('claude-haiku-5-5', {
      input_tokens: 1000,
      output_tokens: 400,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 2000,
    });
    expect(custo).toBe(320);
  });

  it('Sonnet: soma escrita de cache (2,50) e leitura (0,10)', () => {
    const custo = calcularCustoMicroUsd('claude-sonnet-5-5', {
      input_tokens: 1000,
      output_tokens: 100,
      cache_creation_input_tokens: 2000,
      cache_read_input_tokens: 1000,
    });
    // 1000×2 + 100×10 + 2000×2,5 + 1000×0,1 = 2000 + 1000 + 5000 + 100
    expect(custo).toBe(8100);
  });

  it('campos de cache nulos contam como zero', () => {
    const custo = calcularCustoMicroUsd('claude-haiku-5-5', {
      input_tokens: 10,
      output_tokens: 0,
      cache_creation_input_tokens: null,
      cache_read_input_tokens: null,
    });
    expect(custo).toBe(1);
  });

  it('arredonda meio para cima (half-up) em micro-US$ inteiros', () => {
    // 5 tokens de cache_read no Haiku = 5 × 0,01 = 0,05 → 0 ; 50 × 0,01 = 0,5 → 1
    const base = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0 };
    expect(calcularCustoMicroUsd('claude-haiku-5-5', { ...base, cache_read_input_tokens: 5 })).toBe(0);
    expect(calcularCustoMicroUsd('claude-haiku-5-5', { ...base, cache_read_input_tokens: 50 })).toBe(1);
  });

  it('modelo sem preço cadastrado é erro explícito', () => {
    expect(() =>
      calcularCustoMicroUsd('modelo-x' as never, {
        input_tokens: 1,
        output_tokens: 1,
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
      }),
    ).toThrow(/sem preço/);
  });
});
