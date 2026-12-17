import { ultimoDia, competenciaDe, diasNoMes, diasRestantesNoMes, somarMeses } from '../calendario/datas.js';
import { feriadosBancariosNacionais } from '../calendario/feriados.js';
import { aReceberDoMes } from '../ocorrencias/a-receber.js';
import { ocorrenciaCompromisso } from '../ocorrencias/compromissos.js';
import type { PagamentoCompromisso } from '../ocorrencias/compromissos.js';
import { rendaDoMes } from '../ocorrencias/rendas.js';
import type { Recebimento } from '../ocorrencias/rendas.js';
import { aplicarJurosMes } from '../juros/aplicar-juros-mes.js';
import { centavos, dataCivil } from '../tipos/marcas.js';
import type { Centavos, Competencia, DataCivil, Ppm } from '../tipos/marcas.js';
import { alocarSobra } from './alocar-sobra.js';
import { movimentosDeCaixa } from './efeitos.js';
import type { Movimento } from './efeitos.js';
import { saldoDaConta, saldoDaDivida } from './saldos.js';
import type { FeriadosPorAno, Snapshot } from './snapshot.js';

/**
 * PROJEÇÃO MÊS A MÊS. Convenções (resumo; detalhes em docs/plano.md §4):
 * - Caixa(m) = Σ saldos (âncora + movimentos) das contas `entraNoCaixa` no último dia de m
 *              + fluxo projetado acumulado (rendas, a receber, compromissos, gasto diário, pagamentos de dívida).
 * - Posição(m) = Σ saldos das contas `entraNaPosicao` + fluxo projetado acumulado
 *                − faturas e parcelas de conta que ainda vão sair depois de m − saldo das dívidas.
 * - O fluxo projetado só considera datas depois da âncora mais antiga das contas de caixa (antes disso o saldo
 *   informado já o contém). Renda não confirmada nunca entra.
 * - Falta de dado (conta sem saldo, etc.) devolve `incompleta` com as pendências, nunca um palpite.
 * - Extensão do contrato: `Degrau.outrasSaidas` (despesas à vista, parcelas de conta, transferências para fora)
 *   fecha a conservação P3.
 */

export interface ParametrosProjecao {
  gastoDiario: Centavos;
  estrategiaSobra: 'avalanche' | 'ordem_manual';
  horizonteMeses?: number;
}

export type Alerta = 'caixa_negativo' | 'divida_cresce' | 'renda_divergente';

export interface Degrau {
  competencia: Competencia;
  caixaFimMes: Centavos;
  posicaoFimMes: Centavos;
  entradas: Centavos;
  compromissos: Centavos;
  faturasPagas: Centavos;
  pagamentosDivida: Centavos;
  jurosDivida: Centavos;
  gastoDiarioTotal: Centavos;
  outrasSaidas: Centavos;
  sobra: Centavos;
  alertas: Alerta[];
}

export interface Pendencia {
  tipo: 'conta_sem_saldo' | 'divida_sem_saldo' | 'divida_sem_taxa' | 'divida_sem_pagamento';
  id: string;
  descricao: string;
}

export type Projecao =
  | { tipo: 'completa'; degraus: Degrau[]; mesSaida: Competencia | null; motivoSemSaida?: 'divida_cresce' | 'horizonte' }
  | { tipo: 'incompleta'; pendencias: Pendencia[] };

const HORIZONTE_PADRAO = 120;
const FOLGA_DE_OBRIGACOES_FUTURAS = 130; // meses além do horizonte para enxergar parcelas longas

function feriadosEmCache(base: FeriadosPorAno): FeriadosPorAno {
  const cache = new Map<number, ReadonlySet<DataCivil>>();
  return (ano) => {
    const guardado = cache.get(ano);
    if (guardado) return guardado;
    const calculado = base(ano);
    cache.set(ano, calculado);
    return calculado;
  };
}

function feriadosDoAnoEDoSeguinte(feriadosPorAno: FeriadosPorAno, comp: Competencia): ReadonlySet<DataCivil> {
  const ano = Number(comp.slice(0, 4));
  return new Set<DataCivil>([...feriadosPorAno(ano), ...feriadosPorAno(ano + 1)]);
}

function ancoraMaisRecenteAte(s: Snapshot, contaId: string, ate: DataCivil): DataCivil | null {
  let melhor: DataCivil | null = null;
  for (const a of s.saldosInformados) {
    if (a.contaId === contaId && a.data <= ate && (melhor === null || a.data > melhor)) melhor = a.data;
  }
  return melhor;
}

function dividaAtiva(d: Snapshot['dividas'][number], hoje: DataCivil): boolean {
  return d.quitadaEm === null || d.quitadaEm > hoje;
}

function levantarPendencias(s: Snapshot, hoje: DataCivil): Pendencia[] {
  const pendencias: Pendencia[] = [];
  for (const conta of s.contas) {
    if (!conta.entraNoCaixa && !conta.entraNaPosicao) continue;
    if (ancoraMaisRecenteAte(s, conta.id, hoje) === null) {
      pendencias.push({ tipo: 'conta_sem_saldo', id: conta.id, descricao: `Qual é o saldo de ${conta.nome}?` });
    }
  }
  for (const d of s.dividas.filter((x) => dividaAtiva(x, hoje))) {
    if (!saldoDaDivida(s, d.id, hoje).ok) {
      pendencias.push({ tipo: 'divida_sem_saldo', id: d.id, descricao: `Qual é o saldo de ${d.descricao}?` });
    }
    if (d.taxa === null) {
      pendencias.push({ tipo: 'divida_sem_taxa', id: d.id, descricao: `Qual é a taxa de juros de ${d.descricao}?` });
    }
    if (d.pagamentoPlanejado === null) {
      pendencias.push({ tipo: 'divida_sem_pagamento', id: d.id, descricao: `Quanto você planeja pagar por mês em ${d.descricao}?` });
    }
  }
  return pendencias.sort((a, b) => (a.tipo + a.id < b.tipo + b.id ? -1 : 1));
}

function pagamentosDeCompromissos(s: Snapshot): PagamentoCompromisso[] {
  return s.lancamentos.flatMap((l) =>
    l.compromissoId !== null && l.competencia !== null ? [{ compromissoId: l.compromissoId, competencia: l.competencia }] : [],
  );
}

function recebimentosDeRendas(s: Snapshot): Recebimento[] {
  return s.lancamentos.flatMap((l) =>
    l.tipo === 'receita' && l.rendaId !== null && l.competencia !== null
      ? [{ rendaId: l.rendaId, competencia: l.competencia, valor: l.valorTotal, data: l.data }]
      : [],
  );
}

/** Saldo máximo que o core aceita simular: acima disso a dívida é absurda e para de render juros. */
const SALDO_MAXIMO_SIMULADO = 1_000_000_000_000_000;

interface EstadoDivida {
  id: string;
  taxa: Ppm;
  planejado: number;
  prioridade: number;
  saldoInicial: number;
  saldo: number;
}

function estadosDeDividas(s: Snapshot, hoje: DataCivil): EstadoDivida[] {
  return s.dividas
    .filter((d) => dividaAtiva(d, hoje))
    .flatMap((d) => {
      const saldo = saldoDaDivida(s, d.id, hoje);
      if (!saldo.ok || d.taxa === null || d.pagamentoPlanejado === null) return [];
      const inicial = Math.max(0, saldo.valor);
      return [{ id: d.id, taxa: d.taxa, planejado: d.pagamentoPlanejado, prioridade: d.prioridade, saldoInicial: inicial, saldo: inicial }];
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Pagamentos reais de dívida por (dívida, mês): total do mês e parte datada depois de hoje. */
function pagamentosReaisDeDividas(s: Snapshot, hoje: DataCivil): Map<string, { mes: number; futuro: number }> {
  const mapa = new Map<string, { mes: number; futuro: number }>();
  for (const l of s.lancamentos) {
    if (l.tipo !== 'pagamento_divida' || l.dividaId === null) continue;
    const chave = `${l.dividaId}|${competenciaDe(l.data)}`;
    const atual = mapa.get(chave) ?? { mes: 0, futuro: 0 };
    atual.mes += l.valorTotal;
    if (l.data > hoje) atual.futuro += l.valorTotal;
    mapa.set(chave, atual);
  }
  return mapa;
}

interface FluxoDoMes {
  rendasProjetadas: number;
  rendaDivergente: boolean;
  aReceber: number;
  compromissos: number;
  gasto: number;
}

export function projetar(
  s: Snapshot,
  hoje: DataCivil,
  p: ParametrosProjecao,
  feriadosPorAnoBase: FeriadosPorAno = feriadosBancariosNacionais,
): Projecao {
  const pendencias = levantarPendencias(s, hoje);
  if (pendencias.length > 0) return { tipo: 'incompleta', pendencias };

  const feriadosPorAno = feriadosEmCache(feriadosPorAnoBase);
  const horizonte = p.horizonteMeses ?? HORIZONTE_PADRAO;
  const compHoje = competenciaDe(hoje);
  const competencias = Array.from({ length: horizonte }, (_, k) => somarMeses(compHoje, k));
  const fimDe = competencias.map((c) => ultimoDia(c));

  // Só valem âncoras até hoje: o futuro é projeção.
  const ancorado: Snapshot = { ...s, saldosInformados: s.saldosInformados.filter((a) => a.data <= hoje) };
  const contasDoCaixa = s.contas.filter((c) => c.entraNoCaixa);
  const contasDaPosicao = s.contas.filter((c) => c.entraNaPosicao);
  const ancoraDa = new Map(
    s.contas.map((c) => [c.id, ancoraMaisRecenteAte(s, c.id, hoje)] as const),
  );
  const datasDeAncoraDoCaixa = contasDoCaixa.flatMap((c) => ancoraDa.get(c.id) ?? []);
  const dataBase: DataCivil = datasDeAncoraDoCaixa.length > 0 ? datasDeAncoraDoCaixa.reduce((a, b) => (a < b ? a : b)) : hoje;

  const limiteDeMovimentos = ultimoDia(somarMeses(compHoje, horizonte + FOLGA_DE_OBRIGACOES_FUTURAS));
  const movimentos = movimentosDeCaixa(ancorado, dataCivil('0001-01-01'), limiteDeMovimentos, feriadosPorAno);

  const saldoNoFim = (contaId: string, k: number): number => {
    const r = saldoDaConta(ancorado, contaId, fimDe[k] as DataCivil, movimentos);
    return r.ok ? r.valor : 0;
  };

  // Movimentos classificados por mês (a partir do mês de hoje); só contam os posteriores à âncora da conta.
  const noCaixa = new Set(contasDoCaixa.map((c) => c.id));
  const indiceDoMes = new Map(competencias.map((c, k) => [c, k] as const));
  const porMes = competencias.map(() => ({ entradas: 0, faturas: 0, dividas: 0, outras: 0 }));
  const obrigacoesPorMes = competencias.map(() => 0); // faturas e parcelas de conta que saem em cada mês
  let obrigacoesAlemDoHorizonte = 0;
  for (const m of movimentos) {
    const ancora = ancoraDa.get(m.contaId);
    if (ancora === undefined || ancora === null || m.data <= ancora) continue;
    const k = indiceDoMes.get(competenciaDe(m.data));
    const ehObrigacao = m.categoria === 'fatura' || m.categoria === 'parcela_conta';
    if (ehObrigacao && k !== undefined) obrigacoesPorMes[k] = (obrigacoesPorMes[k] as number) + m.valor;
    if (ehObrigacao && k === undefined && m.data > (fimDe[horizonte - 1] as DataCivil)) obrigacoesAlemDoHorizonte += m.valor;
    if (k !== undefined && noCaixa.has(m.contaId)) classificar(m, porMes[k] as (typeof porMes)[number]);
  }
  // obrigacoesDepois[k] = Σ (negativa) dos movimentos de fatura/parcela com data depois do fim do mês k.
  const obrigacoesDepois = competencias.map(() => 0);
  let acumulado = obrigacoesAlemDoHorizonte;
  for (let k = horizonte - 1; k >= 0; k--) {
    obrigacoesDepois[k] = acumulado;
    acumulado += obrigacoesPorMes[k] as number;
  }

  const pagamentos = pagamentosDeCompromissos(s);
  const recebimentos = recebimentosDeRendas(s);
  const fluxoDoMes = (k: number): FluxoDoMes => {
    const comp = competencias[k] as Competencia;
    const feriados = feriadosDoAnoEDoSeguinte(feriadosPorAno, comp);
    let rendasProjetadas = 0;
    let rendaDivergente = false;
    for (const r of s.rendas) {
      const dm = rendaDoMes(r, comp, recebimentos);
      if (dm === null) continue;
      if (dm.divergencia !== null) rendaDivergente = true;
      if (dm.fonte !== 'recebida' && dm.data > dataBase) rendasProjetadas += dm.valor;
    }
    const aReceber = aReceberDoMes(s.aReceber, comp).reduce((t, i) => (i.data > dataBase ? t + i.valor : t), 0);
    let compromissos = 0;
    for (const c of s.compromissos) {
      const o = ocorrenciaCompromisso(c, comp, pagamentos, feriados);
      if (o !== null && !o.paga && o.vence > dataBase) compromissos += o.valor;
    }
    const dias = k === 0 ? diasRestantesNoMes(hoje) : diasNoMes(comp);
    return { rendasProjetadas, rendaDivergente, aReceber, compromissos, gasto: p.gastoDiario * dias };
  };

  const dividas = estadosDeDividas(s, hoje);
  const pagamentosReais = pagamentosReaisDeDividas(s, hoje);
  const saldoInicialDasDividas = dividas.reduce((t, d) => t + d.saldoInicial, 0);

  /** Juros → pagamento real futuro → pagamento planejado restante, por dívida. A alocação da sobra vem depois. */
  const avancarDividasAteOPlanejado = (comp: Competencia): { juros: number; planejado: number; inicio: number[] } => {
    let juros = 0;
    let planejado = 0;
    const inicio: number[] = [];
    for (const d of dividas) {
      inicio.push(d.saldo);
      const rende = d.saldo > SALDO_MAXIMO_SIMULADO ? { saldo: d.saldo, juros: 0 } : aplicarJurosMes(centavos(d.saldo), d.taxa);
      const real = pagamentosReais.get(`${d.id}|${comp}`) ?? { mes: 0, futuro: 0 };
      const aposReal = rende.saldo - Math.min(real.futuro, rende.saldo);
      const devidoPlanejado = Math.min(Math.max(0, d.planejado - real.mes), aposReal);
      d.saldo = aposReal - devidoPlanejado;
      juros += rende.juros;
      planejado += devidoPlanejado;
    }
    return { juros, planejado, inicio };
  };

  const degraus: Degrau[] = [];
  let fluxoAcumulado = 0;
  let mesSaida: Competencia | null = null;
  for (let k = 0; k < horizonte; k++) {
    const comp = competencias[k] as Competencia;
    const f = fluxoDoMes(k);
    const mes = porMes[k] as (typeof porMes)[number];
    const d = avancarDividasAteOPlanejado(comp);

    const entradas = mes.entradas + f.rendasProjetadas + f.aReceber;
    const saidas = f.compromissos + mes.faturas + mes.dividas + d.planejado + mes.outras + f.gasto;
    const sobra = entradas - saidas;
    // Só o fluxo projetado entra no acumulado: os movimentos já estão nos saldos (âncora + lançamentos).
    fluxoAcumulado += f.rendasProjetadas + f.aReceber - f.compromissos - f.gasto - d.planejado;

    const saldosDasContasDoCaixa = contasDoCaixa.reduce((t, c) => t + saldoNoFim(c.id, k), 0);
    const caixaAntesDaAlocacao = saldosDasContasDoCaixa + fluxoAcumulado;
    const totalDasDividas = dividas.reduce((t, x) => t + x.saldo, 0);
    const disponivel = Math.min(sobra, caixaAntesDaAlocacao, totalDasDividas);
    const alocacoes = disponivel > 0
      ? alocarSobra(centavos(disponivel), dividas.map((x) => ({ id: x.id, saldo: centavos(x.saldo), taxa: x.taxa, prioridade: x.prioridade })), p.estrategiaSobra)
      : [];
    let alocado = 0;
    for (const a of alocacoes) {
      const alvo = dividas.find((x) => x.id === a.id);
      if (alvo) alvo.saldo -= a.valor;
      alocado += a.valor;
    }
    fluxoAcumulado -= alocado;

    const saldoDasDividas = dividas.reduce((t, x) => t + x.saldo, 0);
    const caixa = saldosDasContasDoCaixa + fluxoAcumulado;
    const posicao =
      contasDaPosicao.reduce((t, c) => t + saldoNoFim(c.id, k), 0) + fluxoAcumulado + (obrigacoesDepois[k] as number) - saldoDasDividas;

    const alertas: Alerta[] = [];
    if (caixa < 0) alertas.push('caixa_negativo');
    if (dividas.some((x, i) => x.saldo > (d.inicio[i] as number))) alertas.push('divida_cresce');
    if (f.rendaDivergente) alertas.push('renda_divergente');
    if (mesSaida === null && posicao >= 0) mesSaida = comp;

    degraus.push({
      competencia: comp,
      caixaFimMes: centavos(caixa),
      posicaoFimMes: centavos(posicao),
      entradas: centavos(entradas),
      compromissos: centavos(f.compromissos),
      faturasPagas: centavos(mes.faturas),
      pagamentosDivida: centavos(mes.dividas + d.planejado + alocado),
      jurosDivida: centavos(d.juros),
      gastoDiarioTotal: centavos(f.gasto),
      outrasSaidas: centavos(mes.outras),
      sobra: centavos(sobra),
      alertas,
    });
  }

  if (mesSaida !== null) return { tipo: 'completa', degraus, mesSaida };
  const saldoFinalDasDividas = dividas.reduce((t, x) => t + x.saldo, 0);
  const motivoSemSaida = saldoFinalDasDividas > saldoInicialDasDividas ? 'divida_cresce' : 'horizonte';
  return { tipo: 'completa', degraus, mesSaida, motivoSemSaida };
}

function classificar(m: Movimento, mes: { entradas: number; faturas: number; dividas: number; outras: number }): void {
  switch (m.categoria) {
    case 'fatura':
      mes.faturas -= m.valor;
      return;
    case 'pagamento_divida':
      mes.dividas -= m.valor;
      return;
    case 'parcela_conta':
      mes.outras -= m.valor;
      return;
    case 'outro':
      if (m.valor >= 0) mes.entradas += m.valor;
      else mes.outras -= m.valor;
  }
}
