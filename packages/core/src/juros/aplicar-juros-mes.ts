import { centavos } from '../tipos/marcas.js';
import type { Centavos, Ppm } from '../tipos/marcas.js';

const MILHAO = 1_000_000n;

/**
 * Regra única de arredondamento do projeto: half-up para centavos (BigInt, sem ponto flutuante).
 * juros = half_up(saldo × ppm / 10⁶). Saldo <= 0 não rende juros.
 */
export function aplicarJurosMes(saldo: Centavos, taxa: Ppm): { saldo: Centavos; juros: Centavos } {
  if (saldo <= 0 || taxa === 0) return { saldo, juros: centavos(0) };
  const juros = (BigInt(saldo) * BigInt(taxa) + MILHAO / 2n) / MILHAO;
  return { saldo: centavos(saldo + Number(juros)), juros: centavos(Number(juros)) };
}
