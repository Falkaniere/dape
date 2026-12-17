import { competenciaDe } from '@dape/core';
import type { Tx } from '../../portas/executor-transacional';
import type { Relogio } from '../../portas/relogio';
import type { DetalheDeUso, RepositorioUsoIa } from '../../portas/repositorio-uso-ia';

export const VERSAO_DO_TERMO = 'v1';

export interface DependenciasDeUso {
  uso: RepositorioUsoIa;
  relogio: Relogio;
}

export type MotivoDaRecusa = 'sem_consentimento' | 'limite_do_mes';

/** Verifica o consentimento vigente (termo na versão atual, não revogado). */
export async function verificarConsentimento(dep: DependenciasDeUso, tx: Tx): Promise<boolean> {
  return dep.uso.consentimentoVigente(tx, VERSAO_DO_TERMO);
}

/** O primeiro dia do mês de "hoje" (São Paulo), como `aaaa-mm-01`. */
function mesDoUso(dep: DependenciasDeUso): string {
  return `${competenciaDe(dep.relogio.hoje())}-01`;
}

/** Reserva o custo máximo antes de chamar a IA. Sem consentimento ou com o limite estourado, nada é reservado. */
export async function reservarUso(
  dep: DependenciasDeUso, tx: Tx, custoMaxMicrousd: number,
): Promise<{ ok: true; reservado: number } | { ok: false; motivo: MotivoDaRecusa }> {
  if (!(await verificarConsentimento(dep, tx))) return { ok: false, motivo: 'sem_consentimento' };
  const reservou = await dep.uso.reservar(tx, mesDoUso(dep), custoMaxMicrousd);
  return reservou ? { ok: true, reservado: custoMaxMicrousd } : { ok: false, motivo: 'limite_do_mes' };
}

/** Grava o custo real e libera a diferença da reserva. */
export async function acertarUso(dep: DependenciasDeUso, tx: Tx, reservado: number, real: number, detalhe: DetalheDeUso): Promise<void> {
  await dep.uso.acertar(tx, mesDoUso(dep), reservado, real, detalhe);
}

export type ResultadoComUso<T> = { ok: true; valor: T } | { ok: false; motivo: MotivoDaRecusa };

/**
 * Portão da IA: consentimento → reserva → chamada → acerto (ou liberação total se a chamada falhar).
 * A função `chamar` só roda se o portão abrir: recusa = zero chamadas à IA.
 */
export async function comControleDeUso<T>(
  dep: DependenciasDeUso, tx: Tx, custoMaxMicrousd: number,
  chamar: () => Promise<{ valor: T; custoRealMicrousd: number; detalhe: DetalheDeUso }>,
  detalheEmCasoDeErro: DetalheDeUso,
): Promise<ResultadoComUso<T>> {
  const reserva = await reservarUso(dep, tx, custoMaxMicrousd);
  if (!reserva.ok) return reserva;
  try {
    const r = await chamar();
    await acertarUso(dep, tx, reserva.reservado, r.custoRealMicrousd, r.detalhe);
    return { ok: true, valor: r.valor };
  } catch (erro) {
    await acertarUso(dep, tx, reserva.reservado, 0, detalheEmCasoDeErro);
    throw erro;
  }
}
