import { centavos } from '../tipos/marcas.js';
import type { Centavos, Ppm } from '../tipos/marcas.js';
import { aplicarJurosMes } from './aplicar-juros-mes.js';

/** Acima disso a dívida já é absurda e o próximo mês poderia sair do intervalo seguro. */
const LIMITE_SEGURO = 1_000_000_000_000_000;

export interface MesDivida {
  mes: number;
  saldoInicial: Centavos;
  juros: Centavos;
  pagamento: Centavos;
  saldoFinal: Centavos;
}

export interface EvolucaoDivida {
  meses: MesDivida[];
  quitaNoMes: number | null;
  motivo?: 'divida_cresce' | 'divida_estavel';
}

/**
 * Por mês: primeiro os juros sobre o saldo inicial, depois o pagamento (limitado ao saldo com juros).
 * `quitaNoMes` é o 1º mês com saldo final 0; nunca inventa data: se o pagamento do 1º mês não supera os
 * juros, é `null` com `divida_cresce` (menor) ou `divida_estavel` (igual). Saldo <= 0 → `quitaNoMes: 0`.
 */
export function evolucaoDivida(e: { saldo: Centavos; taxa: Ppm; pagamento: Centavos; meses: number }): EvolucaoDivida {
  if (e.saldo <= 0) return { meses: [], quitaNoMes: 0 };

  const meses: MesDivida[] = [];
  let saldo = e.saldo;
  const jurosPrimeiroMes = aplicarJurosMes(e.saldo, e.taxa).juros;

  for (let mes = 1; mes <= e.meses; mes++) {
    if (saldo > LIMITE_SEGURO) break; // dívida explodindo: para antes de estourar o inteiro seguro
    const { saldo: comJuros, juros } = aplicarJurosMes(saldo, e.taxa);
    const pagamento = centavos(Math.min(e.pagamento, comJuros));
    const saldoFinal = centavos(comJuros - pagamento);
    meses.push({ mes, saldoInicial: saldo, juros, pagamento, saldoFinal });
    if (saldoFinal === 0) return { meses, quitaNoMes: mes };
    saldo = saldoFinal;
  }

  if (e.pagamento < jurosPrimeiroMes) return { meses, quitaNoMes: null, motivo: 'divida_cresce' };
  if (e.pagamento === jurosPrimeiroMes) return { meses, quitaNoMes: null, motivo: 'divida_estavel' };
  return { meses, quitaNoMes: null };
}
