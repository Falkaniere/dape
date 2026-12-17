import { paraDiasEpoch } from '../calendario/datas.js';
import type { Centavos, DataCivil } from '../tipos/marcas.js';
import type { LancamentoSnapshot, ParcelaSnapshot } from '../projecao/snapshot.js';

export interface Candidato {
  valor: Centavos;
  data: DataCivil;
  contaId: string | null;
  cartaoId: string | null;
  origem: string;
  idExterno: string | null;
  parcela: { numero: number; total: number } | null;
}

export type Suspeita = { tipo: 'mesmo_id_externo' | 'provavel' | 'parcela_conhecida'; lancamentoId: string };

const JANELA_EM_DIAS = 3;
const PRIORIDADE: Readonly<Record<Suspeita['tipo'], number>> = { mesmo_id_externo: 0, parcela_conhecida: 1, provavel: 2 };

function mesmoMeio(c: Candidato, l: LancamentoSnapshot): boolean {
  if (c.cartaoId !== null) return l.cartaoId === c.cartaoId;
  return c.contaId !== null && l.contaId === c.contaId;
}

function diasDeDiferenca(a: DataCivil, b: DataCivil): number {
  return Math.abs(paraDiasEpoch(a) - paraDiasEpoch(b));
}

/**
 * Suspeitas de duplicata. Nunca funde nada: só aponta.
 * - mesmo_id_externo: mesma origem + id externo (certa: bloqueia);
 * - provavel: mesmo valor exato, mesmo meio, data ±3 dias;
 * - parcela_conhecida: "PARC n/total" igual a uma parcela existente do mesmo meio, com o mesmo valor.
 * A descrição não entra na regra, e valores diferentes nunca geram `provavel`.
 */
export function detectarDuplicatas(
  c: Candidato,
  existentes: readonly LancamentoSnapshot[],
  parcelas: readonly ParcelaSnapshot[],
): Suspeita[] {
  const achadas = new Map<string, Suspeita>();
  const registrar = (s: Suspeita): void => {
    achadas.set(`${s.tipo}|${s.lancamentoId}`, s);
  };

  for (const l of existentes) {
    if (c.idExterno !== null && l.idExterno === c.idExterno && l.origem === c.origem) {
      registrar({ tipo: 'mesmo_id_externo', lancamentoId: l.id });
    }
    if (!mesmoMeio(c, l)) continue;
    if (c.parcela !== null) {
      const conhecida = parcelas.some(
        (p) => p.lancamentoId === l.id && p.numero === c.parcela?.numero && p.total === c.parcela.total && p.valor === c.valor,
      );
      if (conhecida) registrar({ tipo: 'parcela_conhecida', lancamentoId: l.id });
    }
    if (l.valorTotal === c.valor && diasDeDiferenca(l.data, c.data) <= JANELA_EM_DIAS) {
      registrar({ tipo: 'provavel', lancamentoId: l.id });
    }
  }

  return [...achadas.values()].sort(
    (a, b) => PRIORIDADE[a.tipo] - PRIORIDADE[b.tipo] || (a.lancamentoId < b.lancamentoId ? -1 : a.lancamentoId > b.lancamentoId ? 1 : 0),
  );
}
