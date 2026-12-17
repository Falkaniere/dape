import { feriadosBancariosNacionais } from '../calendario/feriados';
import { centavos } from '../tipos/marcas';
import type { Centavos } from '../tipos/marcas';
import { faturasCalculadas } from '../projecao/efeitos';
import type { Snapshot } from '../projecao/snapshot';

/**
 * Compara o total calculado (soma das parcelas da fatura, menos estornos) com o total informado pelo banco.
 * `diferenca` = informado − calculado (null se não há total informado). Fatura desconhecida → zeros.
 */
export function conciliarFatura(
  faturaId: string,
  s: Snapshot,
): { calculado: Centavos; informado: Centavos | null; diferenca: Centavos | null } {
  const fatura = s.faturas.find((f) => f.id === faturaId);
  if (!fatura) return { calculado: centavos(0), informado: null, diferenca: null };
  const calculada = faturasCalculadas(s, feriadosBancariosNacionais).find(
    (f) => f.cartaoId === fatura.cartaoId && f.competencia === fatura.competencia,
  );
  const calculado = calculada?.total ?? centavos(0);
  const informado = fatura.totalInformado;
  return { calculado, informado, diferenca: informado === null ? null : centavos(informado - calculado) };
}
