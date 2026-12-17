/**
 * Preços da spec §6, em MILÉSIMOS de micro-US$ por token (inteiros, sem ponto flutuante):
 * US$ 0,10 por MTok = 0,10 micro-US$ por token = 100 milésimos.
 * Haiku 5.5 vale para prompts de até 100K tokens.
 */
export const PRECOS = {
  verificadoEm: '2026-12-17',
  modelos: {
    'claude-haiku-5-5': { entrada: 100, saida: 500, escritaCache: 125, leituraCache: 10 },
    'claude-sonnet-5-5': { entrada: 2000, saida: 10000, escritaCache: 2500, leituraCache: 100 },
  },
} as const;

export type ModeloIa = keyof typeof PRECOS.modelos;
