import { mesPorExtenso } from '@dape/core';
import type { Competencia } from '@dape/core';

const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

/** "2027-01" → "Jan" (rótulos curtos de eixo). */
export function mesCurto(c: Competencia): string {
  return MESES_CURTOS[Number(c.slice(5, 7)) - 1] as string;
}

/** "2027-03" → "Março" (nome do mês sem o ano). */
export function mesCheio(c: Competencia): string {
  const nome = mesPorExtenso(c).split(' de ')[0] as string;
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}
