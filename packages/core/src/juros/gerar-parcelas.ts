import { dividirEmParcelas } from '../dinheiro/dividir-em-parcelas.js';
import { somarMeses } from '../calendario/datas.js';
import { centavos } from '../tipos/marcas.js';
import type { Centavos, Competencia, Ppm } from '../tipos/marcas.js';
import { parcelaPrice } from './parcela-price.js';

export interface ParcelaGerada {
  numero: number;
  total: number;
  valor: Centavos;
  competencia: Competencia;
}

/**
 * Sem juros (taxa null ou 0): divide o total, com o resto na 1ª parcela.
 * Com juros: n parcelas iguais da tabela Price; `valorTotal` = parcela × n.
 * Sempre Σ parcelas = valorTotal.
 */
export function gerarParcelas(e: {
  total: Centavos;
  n: number;
  taxa: Ppm | null;
  primeiraCompetencia: Competencia;
}): { valorTotal: Centavos; parcelas: ParcelaGerada[] } {
  const valores: Centavos[] =
    e.taxa === null || e.taxa === 0
      ? dividirEmParcelas(e.total, e.n)
      : Array.from({ length: e.n }, () => parcelaPrice(e.total, e.taxa as Ppm, e.n));
  const parcelas = valores.map((valor, i) => ({
    numero: i + 1,
    total: e.n,
    valor,
    competencia: somarMeses(e.primeiraCompetencia, i),
  }));
  return { valorTotal: centavos(valores.reduce((soma, v) => soma + v, 0)), parcelas };
}
