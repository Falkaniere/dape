import { describe, expect, it } from 'vitest';
import { PRECOS } from '../../../../src/server/adaptadores/ia/precos';

describe('PRECOS', () => {
  it('registra a data de verificação e os preços da spec §6 (em milésimos de micro-US$ por token)', () => {
    expect(PRECOS.verificadoEm).toBe('2026-12-17');
    expect(PRECOS.modelos['claude-haiku-5-5']).toEqual({ entrada: 100, saida: 500, escritaCache: 125, leituraCache: 10 });
    expect(PRECOS.modelos['claude-sonnet-5-5']).toEqual({ entrada: 2000, saida: 10000, escritaCache: 2500, leituraCache: 100 });
  });
});
