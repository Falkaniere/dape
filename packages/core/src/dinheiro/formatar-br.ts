import type { Centavos } from '../tipos/marcas.js';

/** 'R$ 1.234,56'; negativo: '−R$ 1.234,56' (sinal U+2212). */
export function formatarBR(c: Centavos): string {
  const abs = Math.abs(c);
  const reais = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const centavosTexto = String(abs % 100).padStart(2, '0');
  return `${c < 0 ? '\u2212' : ''}R$ ${reais},${centavosTexto}`;
}
