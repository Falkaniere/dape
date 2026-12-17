import {
  competenciaDe, datasPadraoDaFatura, detectarDuplicatas, faturaDaCompra, feriadosBancariosNacionais, gerarParcelas,
  formatarBR, formatarDataBR, somarMeses, ultimoDiaValido,
} from '@dape/core';
import type { Centavos, Competencia, DataCivil, Ppm, Snapshot } from '@dape/core';
import type { Tx } from '../../portas/executor-transacional';
import type { NovaFatura, NovaParcela, NovoLancamento, RepositorioLancamentos } from '../../portas/repositorio-lancamentos';
import type { RepositorioPropostas } from '../../portas/repositorio-propostas';
import type { Relogio } from '../../portas/relogio';
import type { RepositorioSnapshot } from '../../portas/repositorio-snapshot';
import { esquemaDadosProposta } from '../../validacao/entrada-lancamento';
import type { DadosProposta } from '../../validacao/entrada-lancamento';

export interface DependenciasDeConfirmacao {
  propostas: RepositorioPropostas;
  lancamentos: RepositorioLancamentos;
  snapshot: RepositorioSnapshot;
  relogio: Relogio;
  ids: () => string;
}

export type ResultadoConfirmacao =
  | { tipo: 'confirmada'; lancamentoId: string }
  | { tipo: 'ja_confirmada'; lancamentoId: string }
  | { tipo: 'nao_encontrada' }
  | { tipo: 'indisponivel'; status: string }
  | { tipo: 'faltam_dados'; campos: string[] }
  | { tipo: 'duplicata'; suspeitas: string[] };

function eAReceber(d: DadosProposta): boolean {
  return d.kind === 'a_receber';
}

function achar<T extends { id: string }>(lista: readonly T[], id: string | null): T | undefined {
  return id === null ? undefined : lista.find((x) => x.id === id);
}

/** Parcelas e faturas novas, tudo pelo core (mesma regra do `criarProposta`). */
function montarParcelas(
  d: DadosProposta, lancamentoId: string, s: Snapshot, ids: () => string,
): { parcelas: NovaParcela[]; faturasNovas: NovaFatura[] } {
  const valor = d.valor as Centavos;
  const data = d.data as DataCivil;
  const taxa = d.jurosPpm === null ? null : (d.jurosPpm as Ppm);
  const feriados = feriadosBancariosNacionais;

  if (d.meioTipo === 'cartao') {
    const cartao = achar(s.cartoes, d.meioId);
    if (!cartao) throw new Error('Cartão da proposta não existe mais');
    const conhecidas = s.faturas.filter((f) => f.cartaoId === cartao.id);
    const primeira = faturaDaCompra(data, cartao, conhecidas, feriados);
    const g = gerarParcelas({ total: valor, n: d.parcelas, taxa, primeiraCompetencia: primeira.competencia });
    const novas = new Map<string, NovaFatura>();
    const parcelas = g.parcelas.map((p): NovaParcela => {
      const conhecida = conhecidas.find((f) => f.competencia === p.competencia);
      let faturaId = conhecida?.id ?? null;
      if (faturaId === null) {
        const existente = novas.get(p.competencia);
        if (existente) faturaId = existente.id;
        else {
          const datas = datasPadraoDaFatura(p.competencia, cartao, feriados(Number(p.competencia.slice(0, 4))));
          const nova: NovaFatura = { id: ids(), cartaoId: cartao.id, competencia: p.competencia, ...datas };
          novas.set(p.competencia, nova);
          faturaId = nova.id;
        }
      }
      return { id: ids(), lancamentoId, numero: p.numero, total: p.total, valor: p.valor, faturaId, venceEm: null, competencia: p.competencia };
    });
    return { parcelas, faturasNovas: [...novas.values()] };
  }

  if (d.parcelas <= 1) return { parcelas: [], faturasNovas: [] };
  const base = competenciaDe(data);
  const dia = Number(data.slice(8, 10));
  const g = gerarParcelas({ total: valor, n: d.parcelas, taxa, primeiraCompetencia: base });
  return {
    parcelas: g.parcelas.map((p) => ({
      id: ids(), lancamentoId, numero: p.numero, total: p.total, valor: p.valor, faturaId: null,
      venceEm: p.numero === 1 ? data : ultimoDiaValido(somarMeses(base, p.numero - 1), dia), competencia: p.competencia,
    })),
    faturasNovas: [],
  };
}

function montarLancamento(d: DadosProposta, id: string, propostaId: string, s: Snapshot, duplicataDeId: string | null): NovoLancamento {
  const data = d.data as DataCivil;
  const original = achar(s.lancamentos, d.estornaId);
  const ehCartao = d.meioTipo === 'cartao';
  const comp: Competencia | null = d.vinculoTipo === 'compromisso' || d.vinculoTipo === 'renda' ? competenciaDe(data) : null;
  return {
    id, tipo: d.tipo, valor: d.valor as Centavos, valorTotal: (d.valorTotal ?? d.valor) as Centavos, data, descricao: d.descricao,
    categoria: d.categoria,
    contaId: d.tipo === 'estorno' ? (original?.contaId ?? null) : ehCartao ? null : d.meioId,
    cartaoId: d.tipo === 'estorno' ? (original?.cartaoId ?? null) : ehCartao ? d.meioId : null,
    contaDestinoId: d.destinoId,
    faturaId: d.vinculoTipo === 'fatura' ? d.vinculoId : null,
    dividaId: d.vinculoTipo === 'divida' ? d.vinculoId : null,
    compromissoId: d.vinculoTipo === 'compromisso' ? d.vinculoId : null,
    rendaId: d.vinculoTipo === 'renda' ? d.vinculoId : null,
    competencia: comp, estornaId: d.estornaId, parcelas: d.parcelas, jurosPpm: d.jurosPpm, origem: d.origem, propostaId,
    documentoId: null, duplicataDeId,
  };
}

/**
 * Confirmação, dentro da transação do usuário JÁ travada (`app.travar_usuario()`):
 * `select … for update` na proposta → se não está pendente devolve o resultado anterior (idempotente) → revalida →
 * `detectarDuplicatas` de novo (409 sem `confirmarMesmoAssim`) → insere lançamento, parcelas e faturas novas →
 * marca a proposta como confirmada. Propostas de `a_receber` irmãs são confirmadas junto.
 */
export async function confirmarProposta(
  dep: DependenciasDeConfirmacao,
  tx: Tx,
  propostaId: string,
  opcoes: { confirmarMesmoAssim: boolean },
): Promise<ResultadoConfirmacao> {
  const proposta = await dep.propostas.bloquear(tx, propostaId);
  if (!proposta) return { tipo: 'nao_encontrada' };
  if (proposta.status === 'confirmada' && proposta.lancamentoId !== null) return { tipo: 'ja_confirmada', lancamentoId: proposta.lancamentoId };
  if (proposta.status !== 'pendente') return { tipo: 'indisponivel', status: proposta.status };

  const parse = esquemaDadosProposta.safeParse(proposta.dados);
  if (!parse.success) return { tipo: 'faltam_dados', campos: ['dados'] };
  const d = parse.data;
  if (eAReceber(d)) return { tipo: 'indisponivel', status: 'a_receber_acompanha_a_compra' };
  const faltando = proposta.camposFaltantes;
  if (faltando.length > 0 || d.valor === null || d.data === null) return { tipo: 'faltam_dados', campos: faltando.length > 0 ? faltando : ['valor'] };

  const { snapshot } = await dep.snapshot.carregar(tx);
  let duplicataDeId: string | null = null;
  if ((d.tipo === 'despesa' || d.tipo === 'receita') && d.meioId !== null && (d.parcelas === 1 || d.parcelaDoDocumento !== null)) {
    const suspeitas = detectarDuplicatas(
      {
        valor: (d.valorTotal ?? d.valor) as Centavos, data: d.data as DataCivil, contaId: d.meioTipo === 'conta' ? d.meioId : null,
        cartaoId: d.meioTipo === 'cartao' ? d.meioId : null, origem: d.origem, idExterno: null, parcela: d.parcelaDoDocumento,
      },
      snapshot.lancamentos, snapshot.parcelas,
    );
    if (suspeitas.length > 0) {
      if (!opcoes.confirmarMesmoAssim) {
        const textos = suspeitas.flatMap((s) => {
          const l = snapshot.lancamentos.find((x) => x.id === s.lancamentoId);
          return l ? [`"${l.descricao}" de ${formatarBR(l.valorTotal)} em ${formatarDataBR(l.data)}`] : [];
        });
        return { tipo: 'duplicata', suspeitas: textos };
      }
      duplicataDeId = suspeitas[0]?.lancamentoId ?? null;
    }
  }

  const lancamentoId = dep.ids();
  const lancamento = montarLancamento(d, lancamentoId, propostaId, snapshot, duplicataDeId);
  const { parcelas, faturasNovas } = montarParcelas(d, lancamentoId, snapshot, dep.ids);
  await dep.lancamentos.inserir(tx, lancamento, parcelas, faturasNovas);
  await dep.propostas.marcarConfirmada(tx, propostaId, lancamentoId);

  for (const irma of await dep.propostas.irmasAReceber(tx, propostaId)) {
    const dadosIrma = esquemaDadosProposta.parse(irma.dados);
    if (dadosIrma.terceiroApelido === null) continue;
    const terceiroId = await dep.lancamentos.acharOuCriarTerceiro(tx, dadosIrma.terceiroApelido, dep.ids());
    await dep.lancamentos.inserirAReceber(tx, { id: dep.ids(), terceiroId, lancamentoId, valor: dadosIrma.valor === null ? null : (dadosIrma.valor as Centavos) });
    await dep.propostas.marcarConfirmada(tx, irma.id, lancamentoId);
  }
  return { tipo: 'confirmada', lancamentoId };
}
