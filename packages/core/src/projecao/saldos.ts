import { centavos } from '../tipos/marcas.js';
import type { Centavos, DataCivil } from '../tipos/marcas.js';
import { falha, ok } from '../tipos/resultado.js';
import type { Resultado } from '../tipos/resultado.js';
import type { Movimento } from './efeitos.js';
import type { SaldoInformado, Snapshot } from './snapshot.js';

/** Última âncora com data ≤ `ate`; desempate determinístico pelo maior valor. */
function ultimaAncora(ancoras: readonly SaldoInformado[], ate: DataCivil): SaldoInformado | null {
  let melhor: SaldoInformado | null = null;
  for (const a of ancoras) {
    if (a.data > ate) continue;
    if (melhor === null || a.data > melhor.data || (a.data === melhor.data && a.valor > melhor.valor)) melhor = a;
  }
  return melhor;
}

/** Saldo = última âncora ≤ `ate` + movimentos da conta depois da âncora (data > âncora e ≤ ate). */
export function saldoDaConta(
  s: Snapshot,
  contaId: string,
  ate: DataCivil,
  movimentos: readonly Movimento[],
): Resultado<Centavos, 'sem_ancora'> {
  const ancora = ultimaAncora(
    s.saldosInformados.filter((a) => a.contaId === contaId),
    ate,
  );
  if (ancora === null) return falha('sem_ancora');
  let saldo: number = ancora.valor;
  for (const m of movimentos) {
    if (m.contaId === contaId && m.data > ancora.data && m.data <= ate) saldo += m.valor;
  }
  return ok(centavos(saldo));
}

/** Saldo da dívida = última âncora ≤ `ate` − pagamentos de dívida depois da âncora. Juros: ver `projetar`. */
export function saldoDaDivida(s: Snapshot, dividaId: string, ate: DataCivil): Resultado<Centavos, 'sem_ancora'> {
  const ancora = ultimaAncora(
    s.saldosInformados.filter((a) => a.dividaId === dividaId),
    ate,
  );
  if (ancora === null) return falha('sem_ancora');
  let saldo: number = ancora.valor;
  for (const l of s.lancamentos) {
    if (l.tipo === 'pagamento_divida' && l.dividaId === dividaId && l.data > ancora.data && l.data <= ate) {
      saldo -= l.valorTotal;
    }
  }
  return ok(centavos(saldo));
}
