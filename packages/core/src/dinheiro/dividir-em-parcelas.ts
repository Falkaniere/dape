import { centavos } from '../tipos/marcas.js';
import type { Centavos } from '../tipos/marcas.js';

/**
 * Divide `total` em `n` parcelas inteiras. O resto inteiro vai na 1ª parcela
 * (10000 / 3 → [3334, 3333, 3333]). A soma é exata e toda parcela é > 0.
 */
export function dividirEmParcelas(total: Centavos, n: number): Centavos[] {
  if (!Number.isInteger(n) || n < 1) throw new Error(`Número de parcelas inválido: ${String(n)}`);
  if (total < n) throw new Error('O total não cobre 1 centavo por parcela');
  const base = Math.floor(total / n);
  const resto = total - base * n;
  return Array.from({ length: n }, (_, i) => centavos(i === 0 ? base + resto : base));
}
