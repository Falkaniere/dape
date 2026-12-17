import { PRECOS, type ModeloIa } from './precos';

export type UsoIa = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens: number | null;
  cache_read_input_tokens: number | null;
};

/** Custo em micro-US$ inteiros (half-up). Só aritmética inteira. */
export function calcularCustoMicroUsd(modelo: ModeloIa, uso: UsoIa): number {
  const preco = PRECOS.modelos[modelo];
  if (!preco) throw new Error(`modelo sem preço cadastrado: ${String(modelo)}`);
  const milesimos =
    uso.input_tokens * preco.entrada +
    uso.output_tokens * preco.saida +
    (uso.cache_creation_input_tokens ?? 0) * preco.escritaCache +
    (uso.cache_read_input_tokens ?? 0) * preco.leituraCache;
  return Math.floor((milesimos + 500) / 1000);
}
