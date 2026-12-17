import { centavos } from '../tipos/marcas.js';
import type { Centavos, Ppm } from '../tipos/marcas.js';

const MILHAO = 1_000_000n;

/**
 * Parcela da tabela Price, em racional exato com um único arredondamento half-up:
 *   PMT = P·ppm·(10⁶+ppm)ⁿ / (10⁶·((10⁶+ppm)ⁿ − 10⁶ⁿ))
 * Garantia adicional: a parcela nunca é menor que ⌈P / n⌉, para que o total pago nunca fique abaixo
 * do principal quando os juros são desprezíveis frente ao arredondamento.
 * Taxa 0 lança: use `dividirEmParcelas`.
 */
export function parcelaPrice(principal: Centavos, taxa: Ppm, n: number): Centavos {
  if (!Number.isInteger(n) || n < 1) throw new Error(`Número de parcelas inválido: ${String(n)}`);
  if (taxa === 0) throw new Error('Taxa 0: use dividirEmParcelas');
  if (principal <= 0) throw new Error('Principal deve ser > 0');

  const base = MILHAO + BigInt(taxa);
  const potencia = base ** BigInt(n);
  const numerador = BigInt(principal) * BigInt(taxa) * potencia;
  const denominador = MILHAO * (potencia - MILHAO ** BigInt(n));
  const pmt = (2n * numerador + denominador) / (2n * denominador);
  const piso = (BigInt(principal) + BigInt(n) - 1n) / BigInt(n);
  return centavos(Number(pmt > piso ? pmt : piso));
}
