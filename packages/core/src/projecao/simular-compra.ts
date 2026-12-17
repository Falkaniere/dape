import { faturaDaCompra } from '../calendario/fatura-da-compra.js';
import { competenciaDe, somarMeses, ultimoDiaValido } from '../calendario/datas.js';
import { feriadosBancariosNacionais } from '../calendario/feriados.js';
import { gerarParcelas } from '../juros/gerar-parcelas.js';

import type { Centavos, Competencia, DataCivil, Ppm } from '../tipos/marcas.js';
import { falha, ok } from '../tipos/resultado.js';
import type { Resultado } from '../tipos/resultado.js';
import { gastoDiarioParaData } from './gasto-diario-para-data.js';
import { projetar } from './projetar.js';
import type { ParametrosProjecao, Projecao } from './projetar.js';
import type { LancamentoSnapshot, ParcelaSnapshot, Snapshot } from './snapshot.js';

export interface CompraSimulada {
  valor: Centavos;
  nParcelas: number;
  taxa: Ppm | null;
  meio: { contaId: string } | { cartaoId: string };
  data: DataCivil;
}

/**
 * `gastoDiarioMaximoParaMesSaida`: o maior gasto diário que ainda mantém a saída no mês de saída do cenário
 * ANTES da compra (null se o cenário atual não tem saída).
 */
export interface ResumoCenario {
  mesSaida: Competencia | null;
  gastoDiarioMaximoParaMesSaida: Centavos | null;
  mesesCaixaNegativo: Competencia[];
}

export const ID_COMPRA_SIMULADA = 'simulacao';

/**
 * Snapshot com a compra virtual. Sem matemática própria: parcelas por `gerarParcelas`, fatura por `faturaDaCompra`.
 * No cartão, as parcelas caem nas faturas; em conta, a 1ª parcela vence na `data` e as demais no mesmo dia dos meses seguintes.
 */
export function aplicarCompraSimulada(s: Snapshot, c: CompraSimulada): Snapshot {
  const feriados = feriadosBancariosNacionais;
  const base = {
    id: ID_COMPRA_SIMULADA, tipo: 'despesa' as const, data: c.data, contaDestinoId: null, faturaId: null, dividaId: null,
    compromissoId: null, competencia: null, rendaId: null, aReceberId: null, estornaId: null, nParcelas: c.nParcelas,
    origem: 'simulacao', idExterno: null, descricao: 'Compra simulada',
  };

  if ('cartaoId' in c.meio) {
    const cartaoId = c.meio.cartaoId;
    const cartao = s.cartoes.find((x) => x.id === cartaoId);
    if (!cartao) throw new Error('Cartão da simulação não existe no snapshot');
    const fatura = faturaDaCompra(c.data, cartao, s.faturas.filter((f) => f.cartaoId === cartaoId), feriados);
    const gerado = gerarParcelas({ total: c.valor, n: c.nParcelas, taxa: c.taxa, primeiraCompetencia: fatura.competencia });
    const lancamento: LancamentoSnapshot = { ...base, valor: c.valor, valorTotal: gerado.valorTotal, contaId: null, cartaoId };
    const parcelas: ParcelaSnapshot[] = gerado.parcelas.map((p) => ({
      lancamentoId: ID_COMPRA_SIMULADA, numero: p.numero, total: p.total, valor: p.valor, faturaId: null, venceEm: null, competencia: p.competencia,
    }));
    return { ...s, lancamentos: [...s.lancamentos, lancamento], parcelas: [...s.parcelas, ...parcelas] };
  }

  const contaId = c.meio.contaId;
  const gerado = gerarParcelas({ total: c.valor, n: c.nParcelas, taxa: c.taxa, primeiraCompetencia: competenciaDe(c.data) });
  const lancamento: LancamentoSnapshot = { ...base, valor: c.valor, valorTotal: gerado.valorTotal, contaId, cartaoId: null };
  if (c.nParcelas === 1) return { ...s, lancamentos: [...s.lancamentos, lancamento] };
  const dia = Number(c.data.slice(8, 10));
  const parcelas: ParcelaSnapshot[] = gerado.parcelas.map((p) => ({
    lancamentoId: ID_COMPRA_SIMULADA, numero: p.numero, total: p.total, valor: p.valor, faturaId: null,
    venceEm: p.numero === 1 ? c.data : ultimoDiaValido(somarMeses(competenciaDe(c.data), p.numero - 1), dia), competencia: p.competencia,
  }));
  return { ...s, lancamentos: [...s.lancamentos, lancamento], parcelas: [...s.parcelas, ...parcelas] };
}

function mesesCaixaNegativo(p: Extract<Projecao, { tipo: 'completa' }>): Competencia[] {
  return p.degraus.filter((d) => d.alertas.includes('caixa_negativo')).map((d) => d.competencia);
}

function diferencaEmMeses(de: Competencia, ate: Competencia): number {
  const indice = (c: Competencia) => Number(c.slice(0, 4)) * 12 + Number(c.slice(5, 7));
  return indice(ate) - indice(de);
}

/** `projetar(snapshot + compra virtual)` comparado com `projetar(snapshot)`. Não grava nada. */
export function simularCompra(
  s: Snapshot,
  hoje: DataCivil,
  p: ParametrosProjecao,
  c: CompraSimulada,
): Resultado<{ antes: ResumoCenario; depois: ResumoCenario; deltaMeses: number | null }, 'incompleta'> {
  const snapshotDepois = aplicarCompraSimulada(s, c);
  const antes = projetar(s, hoje, p);
  const depois = projetar(snapshotDepois, hoje, p);
  if (antes.tipo === 'incompleta' || depois.tipo === 'incompleta') return falha('incompleta');

  const semGasto: Omit<ParametrosProjecao, 'gastoDiario'> =
    p.horizonteMeses === undefined
      ? { estrategiaSobra: p.estrategiaSobra }
      : { estrategiaSobra: p.estrategiaSobra, horizonteMeses: p.horizonteMeses };
  const limite = (snapshot: Snapshot): Centavos | null => {
    if (antes.mesSaida === null) return null;
    const r = gastoDiarioParaData(snapshot, hoje, antes.mesSaida, semGasto);
    return r.ok ? r.valor : null;
  };
  const resumo = (proj: typeof antes, snapshot: Snapshot): ResumoCenario => ({
    mesSaida: proj.mesSaida,
    gastoDiarioMaximoParaMesSaida: limite(snapshot),
    mesesCaixaNegativo: mesesCaixaNegativo(proj),
  });

  const deltaMeses = antes.mesSaida !== null && depois.mesSaida !== null ? diferencaEmMeses(antes.mesSaida, depois.mesSaida) : null;
  return ok({ antes: resumo(antes, s), depois: resumo(depois, snapshotDepois), deltaMeses });
}

