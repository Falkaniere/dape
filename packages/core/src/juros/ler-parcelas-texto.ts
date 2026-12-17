import { falha, ok } from '../tipos/resultado.js';
import type { Resultado } from '../tipos/resultado.js';

const A_VISTA = /^(?:[àa] vista)$/;
const QUANTIDADE = /^(?:em\s+)?(\d+)\s*(?:x|vezes|parcelas?)?$/;
const MAXIMO = 120;

/** Lê "10x", "10 vezes", "em 10", "à vista". Limite 1..120. */
export function lerParcelasTexto(texto: string): Resultado<number, 'invalido'> {
  const t = texto.trim().toLowerCase();
  if (A_VISTA.test(t)) return ok(1);
  const m = QUANTIDADE.exec(t);
  const n = Number(m?.[1]);
  if (!m || n < 1 || n > MAXIMO) return falha('invalido');
  return ok(n);
}
