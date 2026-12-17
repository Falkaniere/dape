import { centavos, competencia, dataCivil } from '../../src/tipos/marcas.js';
import type { Competencia } from '../../src/tipos/marcas.js';
import type { ContaSnapshot, LancamentoSnapshot, Snapshot } from '../../src/projecao/snapshot.js';

export const d = dataCivil;
export const c = competencia;
export const R = centavos;

export function snapshotVazio(): Snapshot {
  return {
    contas: [], saldosInformados: [], cartoes: [], faturas: [], lancamentos: [], parcelas: [],
    compromissos: [], rendas: [], aReceber: [], dividas: [],
  };
}

export function contaCorrente(id = 'cc', sobre: Partial<ContaSnapshot> = {}): ContaSnapshot {
  return { id, nome: 'Conta Itaú', tipo: 'corrente', entraNoCaixa: true, entraNaPosicao: true, ...sobre };
}

export function lanc(id: string, sobre: Partial<LancamentoSnapshot>): LancamentoSnapshot {
  const valor = sobre.valor ?? centavos(1000);
  return {
    id, tipo: 'despesa', valor, valorTotal: sobre.valorTotal ?? valor, data: d('2027-01-01'),
    contaId: null, cartaoId: null, contaDestinoId: null, faturaId: null, dividaId: null,
    compromissoId: null, competencia: null, rendaId: null, aReceberId: null, estornaId: null,
    nParcelas: 1, origem: 'manual', idExterno: null, descricao: id, ...sobre,
  };
}

export function parcela(lancamentoId: string, numero: number, total: number, valor: number, comp: Competencia) {
  return { lancamentoId, numero, total, valor: centavos(valor), faturaId: null, venceEm: null, competencia: comp };
}
