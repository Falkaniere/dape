import { centavos } from '../tipos/marcas.js';
import type { Centavos, Competencia, DataCivil } from '../tipos/marcas.js';
import { falha, ok } from '../tipos/resultado.js';
import type { Resultado } from '../tipos/resultado.js';
import { projetar } from './projetar.js';
import type { ParametrosProjecao } from './projetar.js';
import type { Snapshot } from './snapshot.js';

const TETO_PADRAO = 100_000; // R$ 1.000 por dia

/**
 * Maior gasto diário `g` em [0, teto] tal que o mês de saída é ≤ `alvo`.
 * Busca binária, válida porque gastar menos nunca atrasa a saída (P1). `ok(null)` se nem g = 0 alcança.
 */
export function gastoDiarioParaData(
  s: Snapshot,
  hoje: DataCivil,
  alvo: Competencia,
  p: Omit<ParametrosProjecao, 'gastoDiario'>,
  teto: Centavos = centavos(TETO_PADRAO),
): Resultado<Centavos | null, 'incompleta'> {
  let incompleta = false;
  const saiAte = (g: number): boolean => {
    const r = projetar(s, hoje, { ...p, gastoDiario: centavos(g) });
    if (r.tipo === 'incompleta') {
      incompleta = true;
      return false;
    }
    return r.mesSaida !== null && r.mesSaida <= alvo;
  };

  if (!saiAte(0)) return incompleta ? falha('incompleta') : ok(null);
  if (saiAte(teto)) return ok(teto);

  let bom = 0;
  let ruim: number = teto;
  while (ruim - bom > 1) {
    const meio = Math.floor((bom + ruim) / 2);
    if (saiAte(meio)) bom = meio;
    else ruim = meio;
  }
  return ok(centavos(bom));
}
