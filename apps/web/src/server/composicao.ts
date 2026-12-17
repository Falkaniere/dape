import { criarConexao } from './adaptadores/db/conexao';
import { ExecutorTransacionalPostgres } from './adaptadores/db/com-transacao-do-usuario';
import { RepositorioCadastrosDrizzle } from './adaptadores/db/repositorio-cadastros-drizzle';
import { RepositorioOperacaoSql } from './adaptadores/db/repositorio-operacao-sql';
import { criarVerificadorDoAmbiente } from './adaptadores/sessao/verificador-jwks';
import type { DependenciasDoPortao } from './casos-de-uso/cadastros/tratar-cadastro';
import type { DependenciasDoPortaoDePropostas } from './casos-de-uso/propostas/portao-propostas';
import { RepositorioLancamentosDrizzle } from './adaptadores/db/repositorio-lancamentos-drizzle';
import { RepositorioPropostasDrizzle } from './adaptadores/db/repositorio-propostas-drizzle';
import { RepositorioPreferenciasDrizzle } from './adaptadores/db/repositorio-preferencias-drizzle';
import { RepositorioUsoIaSql } from './adaptadores/db/repositorio-uso-ia-sql';
import type { DependenciasDoConsentimento } from './casos-de-uso/ia/tratar-consentimento';
import type { DependenciasDasPreferencias } from './casos-de-uso/salvar-preferencias-do-mapa';
import type { DependenciasDoPortaoDoMapa } from './casos-de-uso/portao-mapa';
import { RepositorioSnapshotDrizzle } from './adaptadores/db/repositorio-snapshot-drizzle';
import { novoId } from './infra/ids';
import { RelogioSaoPaulo } from './infra/relogio-sao-paulo';

/** Raiz de composição: liga portas a adaptadores, uma vez por processo e só no primeiro uso. */
let dependencias: DependenciasDoPortao | undefined;

export function dependenciasDoPortao(): DependenciasDoPortao {
  if (dependencias) return dependencias;
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('DATABASE_URL não definida');
  dependencias = {
    executor: new ExecutorTransacionalPostgres(criarConexao(url)),
    verificador: criarVerificadorDoAmbiente(),
    // DAPE_RELOGIO_FIXO (aaaa-mm-ddThh:mm:ssZ) existe só para os testes e2e determinísticos; em produção fica indefinido.
    relogio: new RelogioSaoPaulo(process.env['DAPE_RELOGIO_FIXO'] ? () => new Date(process.env['DAPE_RELOGIO_FIXO'] as string) : undefined),
    ids: novoId,
    repo: new RepositorioCadastrosDrizzle(),
    operacao: new RepositorioOperacaoSql(),
  };
  return dependencias;
}

let dependenciasDePropostas: DependenciasDoPortaoDePropostas | undefined;

export function dependenciasDoPortaoDePropostas(): DependenciasDoPortaoDePropostas {
  if (dependenciasDePropostas) return dependenciasDePropostas;
  const base = dependenciasDoPortao();
  dependenciasDePropostas = {
    executor: base.executor, verificador: base.verificador, operacao: base.operacao, relogio: base.relogio, ids: base.ids,
    propostas: new RepositorioPropostasDrizzle(), lancamentos: new RepositorioLancamentosDrizzle(), snapshot: new RepositorioSnapshotDrizzle(),
  };
  return dependenciasDePropostas;
}

let dependenciasDeMapa: DependenciasDoPortaoDoMapa | undefined;

export function dependenciasDoMapa(): DependenciasDoPortaoDoMapa {
  if (dependenciasDeMapa) return dependenciasDeMapa;
  const base = dependenciasDoPortao();
  dependenciasDeMapa = {
    executor: base.executor, verificador: base.verificador, relogio: base.relogio,
    snapshot: new RepositorioSnapshotDrizzle(), preferencias: new RepositorioPreferenciasDrizzle(),
  };
  return dependenciasDeMapa;
}

export function dependenciasDasPreferencias(): DependenciasDasPreferencias {
  const base = dependenciasDoPortao();
  return { executor: base.executor, verificador: base.verificador, operacao: base.operacao, preferencias: dependenciasDoMapa().preferencias };
}

export function dependenciasDoConsentimento(): DependenciasDoConsentimento {
  const base = dependenciasDoPortao();
  return { executor: base.executor, verificador: base.verificador, operacao: base.operacao, uso: new RepositorioUsoIaSql() };
}
