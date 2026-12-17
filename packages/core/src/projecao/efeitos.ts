import { ajustarParaDiaUtil } from '../calendario/dia-util.js';
import { datasPadraoDaFatura, faturaDaCompra } from '../calendario/fatura-da-compra.js';
import type { FaturaConhecida } from '../calendario/fatura-da-compra.js';
import { centavos } from '../tipos/marcas.js';
import type { Centavos, Competencia, DataCivil } from '../tipos/marcas.js';
import type { FeriadosPorAno, LancamentoSnapshot, Snapshot } from './snapshot.js';

/**
 * EFEITOS DOS LANÇAMENTOS NO CAIXA (regras; só lançamentos vigentes chegam aqui)
 *
 * - Despesa em conta, à vista: −valorTotal na `data`.
 * - Despesa em conta, parcelada (boleto ou carnê): −parcela em cada `venceEm` (categoria `parcela_conta`).
 * - Despesa no cartão: nenhum efeito direto. A fatura (soma das parcelas da competência, menos créditos de
 *   estorno) sai da `contaPagamentoId` no `venceEm` ajustado — A MENOS QUE já exista `pagamento_fatura`
 *   para aquela fatura: então vale o pagamento real (categoria `fatura`).
 * - Receita: +valorTotal na `data`.
 * - Transferência: −na origem, +no destino (mesma data).
 * - Pagamento de fatura: −na conta e quita a fatura. NÃO é despesa nova.
 * - Pagamento de dívida: −na conta (categoria `pagamento_divida`); reduz a dívida em `saldoDaDivida`.
 * - Estorno: o inverso do efeito do original no mesmo meio. Despesa em conta → +valor na data do estorno;
 *   despesa no cartão → crédito na fatura em que a `data` do estorno cai (pode deixar a fatura negativa,
 *   que é tratada como crédito simétrico); receita → −valor. Estorno sem original vigente é ignorado.
 * - Saldo = última âncora ≤ `ate` + movimentos depois da âncora (ver `saldos.ts`).
 *
 * Limitação v1: estorno de compra parcelada em conta não cancela as parcelas futuras (use "desfazer").
 */

export type CategoriaMovimento = 'fatura' | 'pagamento_divida' | 'parcela_conta' | 'outro';

/** `+` entra na conta, `−` sai. */
export interface Movimento {
  data: DataCivil;
  contaId: string;
  valor: Centavos;
  categoria: CategoriaMovimento;
}

export interface FaturaCalculada {
  cartaoId: string;
  competencia: Competencia;
  faturaId: string | null;
  fechaEm: DataCivil;
  venceEm: DataCivil;
  /** Soma das cobranças menos créditos; pode ser negativa. */
  total: Centavos;
}

function chave(cartaoId: string, competencia: Competencia): string {
  return `${cartaoId}|${competencia}`;
}

function conhecidasDoCartao(s: Snapshot, cartaoId: string): FaturaConhecida[] {
  return s.faturas.filter((f) => f.cartaoId === cartaoId);
}

/** Cobranças por fatura (cartão × competência do vencimento), com as datas conhecidas ou as padrão. */
export function faturasCalculadas(s: Snapshot, feriadosPorAno: FeriadosPorAno): FaturaCalculada[] {
  const cartoes = new Map(s.cartoes.map((c) => [c.id, c]));
  const porId = new Map(s.lancamentos.map((l) => [l.id, l]));
  const totais = new Map<string, { cartaoId: string; competencia: Competencia; total: number }>();

  const somar = (cartaoId: string, competencia: Competencia, valor: number): void => {
    const k = chave(cartaoId, competencia);
    const atual = totais.get(k) ?? { cartaoId, competencia, total: 0 };
    atual.total += valor;
    totais.set(k, atual);
  };

  const competenciaDaCompra = (cartaoId: string, data: DataCivil): Competencia | null => {
    const cartao = cartoes.get(cartaoId);
    return cartao ? faturaDaCompra(data, cartao, conhecidasDoCartao(s, cartaoId), feriadosPorAno).competencia : null;
  };

  for (const l of s.lancamentos) {
    if (l.tipo === 'despesa' && l.cartaoId !== null) {
      const parcelas = s.parcelas.filter((p) => p.lancamentoId === l.id);
      if (parcelas.length > 0) {
        for (const p of parcelas) somar(l.cartaoId, p.competencia, p.valor);
      } else {
        const comp = competenciaDaCompra(l.cartaoId, l.data);
        if (comp !== null) somar(l.cartaoId, comp, l.valorTotal);
      }
    } else if (l.tipo === 'estorno' && l.estornaId !== null) {
      const original = porId.get(l.estornaId);
      if (original?.tipo === 'despesa' && original.cartaoId !== null) {
        const comp = competenciaDaCompra(original.cartaoId, l.data);
        if (comp !== null) somar(original.cartaoId, comp, -l.valorTotal);
      }
    }
  }

  const resultado: FaturaCalculada[] = [];
  for (const { cartaoId, competencia, total } of totais.values()) {
    const cartao = cartoes.get(cartaoId);
    if (!cartao) continue;
    const conhecida = conhecidasDoCartao(s, cartaoId).find((f) => f.competencia === competencia);
    const datas =
      conhecida ?? datasPadraoDaFatura(competencia, cartao, feriadosPorAno(Number(competencia.slice(0, 4))));
    resultado.push({
      cartaoId, competencia, faturaId: conhecida?.id ?? null,
      fechaEm: datas.fechaEm, venceEm: datas.venceEm, total: centavos(total),
    });
  }
  return resultado.sort((a, b) => (a.venceEm < b.venceEm ? -1 : a.venceEm > b.venceEm ? 1 : a.cartaoId < b.cartaoId ? -1 : 1));
}

function movimentosDoLancamento(l: LancamentoSnapshot, s: Snapshot, porId: Map<string, LancamentoSnapshot>): Movimento[] {
  const mov = (contaId: string, data: DataCivil, valor: number, categoria: CategoriaMovimento = 'outro'): Movimento => ({
    data, contaId, valor: centavos(valor), categoria,
  });
  switch (l.tipo) {
    case 'receita':
      return l.contaId === null ? [] : [mov(l.contaId, l.data, l.valorTotal)];
    case 'transferencia':
      return l.contaId === null || l.contaDestinoId === null
        ? []
        : [mov(l.contaId, l.data, -l.valorTotal), mov(l.contaDestinoId, l.data, l.valorTotal)];
    case 'pagamento_fatura':
      return l.contaId === null ? [] : [mov(l.contaId, l.data, -l.valorTotal, 'fatura')];
    case 'pagamento_divida':
      return l.contaId === null ? [] : [mov(l.contaId, l.data, -l.valorTotal, 'pagamento_divida')];
    case 'despesa': {
      if (l.contaId === null) return []; // cartão: efeito via fatura
      const parcelas = s.parcelas.filter((p) => p.lancamentoId === l.id);
      if (parcelas.length <= 1 && l.nParcelas <= 1) return [mov(l.contaId, l.data, -l.valorTotal)];
      return parcelas.map((p) => mov(l.contaId as string, p.venceEm ?? l.data, -p.valor, 'parcela_conta'));
    }
    case 'estorno': {
      const original = l.estornaId === null ? undefined : porId.get(l.estornaId);
      if (original?.contaId == null) return [];
      if (original.tipo === 'despesa') return [mov(original.contaId, l.data, l.valorTotal)];
      if (original.tipo === 'receita') return [mov(original.contaId, l.data, -l.valorTotal)];
      return [];
    }
  }
}

/** Todos os movimentos de conta (de qualquer conta) com `de ≤ data ≤ ate`, ordenados por data. */
export function movimentosDeCaixa(
  s: Snapshot,
  de: DataCivil,
  ate: DataCivil,
  feriadosPorAno: FeriadosPorAno,
): Movimento[] {
  const porId = new Map(s.lancamentos.map((l) => [l.id, l]));
  const todos: Movimento[] = s.lancamentos.flatMap((l) => movimentosDoLancamento(l, s, porId));

  const faturasPagas = new Set<string>();
  for (const l of s.lancamentos) {
    const f = l.tipo === 'pagamento_fatura' && l.faturaId !== null ? s.faturas.find((x) => x.id === l.faturaId) : undefined;
    if (f) faturasPagas.add(chave(f.cartaoId, f.competencia));
  }
  const contaDoCartao = new Map(s.cartoes.map((c) => [c.id, c.contaPagamentoId]));
  for (const f of faturasCalculadas(s, feriadosPorAno)) {
    const contaId = contaDoCartao.get(f.cartaoId);
    if (contaId === undefined || f.total === 0 || faturasPagas.has(chave(f.cartaoId, f.competencia))) continue;
    todos.push({ data: ajustarParaDiaUtil(f.venceEm, feriadosPorAno(Number(f.venceEm.slice(0, 4)))), contaId, valor: centavos(-f.total), categoria: 'fatura' });
  }

  return todos
    .filter((m) => m.data >= de && m.data <= ate)
    .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : a.contaId < b.contaId ? -1 : a.contaId > b.contaId ? 1 : a.valor - b.valor));
}
