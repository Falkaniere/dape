import type { ClaimsUsuario, ExecutorTransacional } from '../../portas/executor-transacional';
import type { RepositorioLotes } from '../../portas/repositorio-lotes';
import type { Relogio } from '../../portas/relogio';
import { confirmarProposta } from '../propostas/confirmar-proposta';
import type { DependenciasDeConfirmacao } from '../propostas/confirmar-proposta';

export interface DependenciasDaDecisao {
  executor: ExecutorTransacional;
  lotes: RepositorioLotes;
  confirmacao: DependenciasDeConfirmacao;
  relogio: Pick<Relogio, 'agora'>;
}

export type Decisao = { modo: 'todas' } | { modo: 'selecionadas'; ids: readonly string[] } | { modo: 'descartar' };

export type ResultadoDaDecisao =
  | { tipo: 'decidido'; confirmadas: number; descartadas: number; naoConfirmadas: { propostaId: string; motivo: string }[] }
  | { tipo: 'nao_encontrado' };

const VINTE_E_QUATRO_HORAS_MS = 24 * 60 * 60 * 1000;

/**
 * "Confirmar todas" confirma as pendentes completas e SEM suspeita de duplicata (as duplicatas ficam desmarcadas).
 * "Selecionadas" confirma exatamente as escolhidas (escolher uma duplicata é a confirmação explícita dela).
 * O que sobra é descartado e o arquivo do documento é agendado para apagar em 24 h.
 */
export async function decidirLote(dep: DependenciasDaDecisao, claims: ClaimsUsuario, loteId: string, decisao: Decisao): Promise<ResultadoDaDecisao> {
  return dep.executor.comTransacaoDoUsuario(
    claims,
    async (tx): Promise<ResultadoDaDecisao> => {
      const propostas = await dep.lotes.propostasDoLote(tx, loteId);
      if (propostas === null) return { tipo: 'nao_encontrado' };
      const pendentes = propostas.filter((p) => p.status === 'pendente');
      const escolhidas = new Set(
        decisao.modo === 'descartar'
          ? []
          : decisao.modo === 'selecionadas'
            ? decisao.ids
            : pendentes.filter((p) => p.camposFaltantes.length === 0 && !p.temSuspeitaDeDuplicata).map((p) => p.id),
      );

      let confirmadas = 0;
      const naoConfirmadas: { propostaId: string; motivo: string }[] = [];
      for (const p of pendentes.filter((x) => escolhidas.has(x.id))) {
        const r = await confirmarProposta(dep.confirmacao, tx, p.id, { confirmarMesmoAssim: decisao.modo === 'selecionadas' });
        if (r.tipo === 'confirmada' || r.tipo === 'ja_confirmada') confirmadas++;
        else naoConfirmadas.push({ propostaId: p.id, motivo: r.tipo });
      }
      const paraDescartar = pendentes.filter((p) => !escolhidas.has(p.id)).map((p) => p.id);
      await dep.lotes.descartar(tx, paraDescartar);
      const agora = dep.relogio.agora();
      await dep.lotes.decidir(tx, loteId, agora, new Date(agora.getTime() + VINTE_E_QUATRO_HORAS_MS));
      return { tipo: 'decidido', confirmadas, descartadas: paraDescartar.length, naoConfirmadas };
    },
    { escrita: true },
  );
}
