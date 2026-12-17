import type { RotaIa } from '../../portas/cliente-ia';
import type { ModeloIa } from './precos';
export type Esforco = 'low' | 'medium' | 'high';
export type EsforcoPorRota = Partial<Record<RotaIa, Esforco>>;

export type Roteamento = { modelo: ModeloIa; effort: Esforco; timeoutMs: number; usarFallback: boolean };

/** Texto → Haiku; anexo (PDF/imagem) → Sonnet com fallback server-side. Esforço ajustável até a avaliação (T42). */
export function rotearModelo(rota: RotaIa, esforco: EsforcoPorRota = {}): Roteamento {
  if (rota === 'texto') {
    return { modelo: 'claude-haiku-5-5', effort: esforco.texto ?? 'low', timeoutMs: 30_000, usarFallback: false };
  }
  return { modelo: 'claude-sonnet-5-5', effort: esforco.anexo ?? 'medium', timeoutMs: 120_000, usarFallback: true };
}
