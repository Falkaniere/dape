import {
  NOMES_DOS_MESES, competenciaDe, diaDaSemana, feriadosBancariosNacionais, ocorrenciaCompromisso, somarMeses, ultimoDia,
} from '@dape/core';
import type { Centavos, Competencia, DataCivil, Snapshot } from '@dape/core';

export interface ItemAPagar {
  compromissoId: string;
  descricao: string;
  valor: Centavos;
  vence: DataCivil;
  dia: number;
  diaDaSemana: 'dom' | 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sáb';
}
export interface PeriodoAPagar {
  titulo: string;
  total: Centavos;
  itens: ItemAPagar[];
}
export interface ItemParcela {
  lancamentoId: string;
  descricao: string;
  valorParcela: Centavos;
  restantes: number;
  fimEm: Competencia;
}
export interface ResumoParcelas {
  titulo: string;
  totalMensal: Centavos;
  mesSemParcelas: Competencia | null;
  itens: ItemParcela[];
  linhaDoTempo: { competencia: Competencia; ativos: string[] }[];
}
export interface ContasAPagar {
  periodos: PeriodoAPagar[];
  parcelas: ResumoParcelas;
}

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;
const EM_PALAVRAS = ['', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
const MESES_DA_LINHA_DO_TEMPO = 12;

function nomeDoMes(c: Competencia): string {
  return NOMES_DOS_MESES[Number(c.slice(5, 7)) - 1] as string;
}

function periodo(titulo: string, itens: ItemAPagar[]): PeriodoAPagar | null {
  if (itens.length === 0) return null;
  const ordenados = [...itens].sort((a, b) => (a.vence < b.vence ? -1 : a.vence > b.vence ? 1 : a.descricao < b.descricao ? -1 : 1));
  return { titulo, itens: ordenados, total: ordenados.reduce((t, i) => (t + i.valor) as Centavos, 0 as Centavos) };
}

function contasPorPeriodo(s: Snapshot, hoje: DataCivil): PeriodoAPagar[] {
  const atual = competenciaDe(hoje);
  const proxima = somarMeses(atual, 1);
  const pagos = s.lancamentos.flatMap((l) => (l.compromissoId !== null && l.competencia !== null ? [{ compromissoId: l.compromissoId, competencia: l.competencia }] : []));
  const feriados = new Set<DataCivil>([...feriadosBancariosNacionais(Number(atual.slice(0, 4))), ...feriadosBancariosNacionais(Number(atual.slice(0, 4)) + 1)]);

  const todos: ItemAPagar[] = [];
  for (const comp of [atual, proxima]) {
    for (const c of s.compromissos) {
      const o = ocorrenciaCompromisso(c, comp, pagos, feriados);
      if (o === null || o.paga) continue;
      todos.push({ compromissoId: c.id, descricao: c.descricao, valor: o.valor, vence: o.vence, dia: Number(o.vence.slice(8, 10)), diaDaSemana: DIAS[diaDaSemana(o.vence)] as ItemAPagar['diaDaSemana'] });
    }
  }
  const mesDe = (d: DataCivil) => competenciaDe(d);
  const vencidas = todos.filter((i) => i.vence < hoje);
  const ateOFim = todos.filter((i) => i.vence >= hoje && mesDe(i.vence) === atual);
  const noMesSeguinte = todos.filter((i) => mesDe(i.vence) === proxima);
  const mesSeguinte = nomeDoMes(proxima);

  return [
    periodo('Já venceram e ainda não foram pagas', vencidas),
    periodo(`Até ${Number(ultimoDia(atual).slice(8, 10))} de ${nomeDoMes(atual)}`, ateOFim),
    periodo(`Começo de ${mesSeguinte}`, noMesSeguinte.filter((i) => i.dia <= 15)),
    periodo(`Fim de ${mesSeguinte}`, noMesSeguinte.filter((i) => i.dia > 15)),
  ].filter((p): p is PeriodoAPagar => p !== null);
}

function resumoDasParcelas(s: Snapshot, hoje: DataCivil): ResumoParcelas {
  const atual = competenciaDe(hoje);
  const itens: ItemParcela[] = [];
  const competenciasPorLancamento = new Map<string, Set<Competencia>>();
  for (const l of s.lancamentos) {
    if (l.tipo !== 'despesa' || l.nParcelas <= 1) continue;
    const restantes = s.parcelas.filter((p) => p.lancamentoId === l.id && p.competencia >= atual).sort((a, b) => a.numero - b.numero);
    const primeira = restantes[0];
    const ultima = restantes[restantes.length - 1];
    if (!primeira || !ultima) continue;
    itens.push({ lancamentoId: l.id, descricao: l.descricao, valorParcela: primeira.valor, restantes: restantes.length, fimEm: ultima.competencia });
    competenciasPorLancamento.set(l.id, new Set(restantes.map((p) => p.competencia)));
  }
  itens.sort((a, b) => (a.fimEm < b.fimEm ? -1 : a.fimEm > b.fimEm ? 1 : 0));
  if (itens.length === 0) return { titulo: '', totalMensal: 0 as Centavos, mesSemParcelas: null, itens, linhaDoTempo: [] };

  const outras = itens.length - 1;
  const titulo = outras === 0 ? (itens[0] as ItemParcela).descricao : `${(itens[0] as ItemParcela).descricao} e mais ${outras < EM_PALAVRAS.length ? EM_PALAVRAS[outras] : String(outras)}`;
  const ultimoMes = itens.reduce((m, i) => (i.fimEm > m ? i.fimEm : m), atual);
  return {
    titulo,
    totalMensal: itens.reduce((t, i) => (t + i.valorParcela) as Centavos, 0 as Centavos),
    mesSemParcelas: somarMeses(ultimoMes, 1),
    itens,
    linhaDoTempo: Array.from({ length: MESES_DA_LINHA_DO_TEMPO }, (_, k) => {
      const competencia = somarMeses(atual, k);
      return { competencia, ativos: itens.filter((i) => competenciasPorLancamento.get(i.lancamentoId)?.has(competencia)).map((i) => i.lancamentoId) };
    }),
  };
}

/** Tela Contas: o que falta pagar (por período, só de compromissos ainda não pagos) e as parcelas com o mês em que acabam. */
export function obterContasAPagar(s: Snapshot, hoje: DataCivil): ContasAPagar {
  return { periodos: contasPorPeriodo(s, hoje), parcelas: resumoDasParcelas(s, hoje) };
}
