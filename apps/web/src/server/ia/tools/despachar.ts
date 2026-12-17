import type { ContextoDoLote, DependenciasDeProposta } from '../../casos-de-uso/propostas/criar-proposta';
import type { DependenciasDoMapa } from '../../casos-de-uso/obter-mapa';
import type { Tx } from '../../portas/executor-transacional';
import { consultarMapa } from './consultar-mapa';
import { NOMES_DAS_TOOLS } from './definicoes';
import type { NomeDaTool, ResultadoTool } from './definicoes';
import { listarContas } from './listar-contas';
import { proporLancamento } from './propor-lancamento';
import { simularCompra } from './simular-compra';

export interface DependenciasDasTools {
  propostas: DependenciasDeProposta;
  mapa: DependenciasDoMapa;
}

function ehNomeDeTool(nome: string): nome is NomeDaTool {
  return (NOMES_DAS_TOOLS as readonly string[]).includes(nome);
}

/** Ponto único de entrada das tools. Nome desconhecido vira erro com instrução, nunca exceção. */
export async function despacharTool(
  dep: DependenciasDasTools,
  tx: Tx,
  nome: string,
  entrada: unknown,
  contexto: ContextoDoLote = {},
): Promise<ResultadoTool> {
  if (!ehNomeDeTool(nome)) return { erro: true, conteudo: `Ferramenta desconhecida. Use apenas: ${NOMES_DAS_TOOLS.join(', ')}.` };
  switch (nome) {
    case 'propor_lancamento':
      return proporLancamento(dep.propostas, tx, entrada, contexto);
    case 'consultar_mapa':
      return consultarMapa(dep.mapa, tx, entrada);
    case 'simular_compra':
      return simularCompra({ snapshot: dep.mapa.snapshot, preferencias: dep.mapa.preferencias, relogio: dep.mapa.relogio }, tx, entrada);
    case 'listar_contas':
      return listarContas({ snapshot: dep.mapa.snapshot }, tx, entrada);
  }
}
