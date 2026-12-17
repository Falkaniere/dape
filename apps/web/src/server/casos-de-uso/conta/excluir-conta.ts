import type { ArmazenamentoPrivilegiado } from '../../portas/armazenamento';
import type { ExclusaoDeUsuario, VerificadorDeCodigo } from '../../portas/exclusao-de-conta';
import type { ClaimsUsuario } from '../../portas/executor-transacional';
import type { Logger } from '../../portas/logger';

export interface DependenciasDaExclusao {
  codigos: VerificadorDeCodigo;
  armazenamento: ArmazenamentoPrivilegiado;
  usuarios: ExclusaoDeUsuario;
  logger: Logger;
}

export type ResultadoDaExclusao =
  | { tipo: 'excluida' }
  | { tipo: 'recusada'; motivo: 'confirmacao' | 'sem_email' | 'codigo' };

/**
 * Exige digitar "excluir" e o código OTP do próprio e-mail. Ordem: arquivos do Storage → usuário no Auth (service_role)
 * → cascade do banco. Registra só um contador anônimo (nenhum id, e-mail ou valor).
 */
export async function excluirConta(
  dep: DependenciasDaExclusao,
  claims: ClaimsUsuario,
  entrada: { confirmacao: string; codigo: string },
): Promise<ResultadoDaExclusao> {
  if (entrada.confirmacao.trim().toLowerCase() !== 'excluir') return { tipo: 'recusada', motivo: 'confirmacao' };
  if (!claims.email) return { tipo: 'recusada', motivo: 'sem_email' };
  if (!(await dep.codigos.verificar(claims.email, entrada.codigo.trim()))) return { tipo: 'recusada', motivo: 'codigo' };
  await dep.armazenamento.apagarPrefixo(claims.sub);
  await dep.usuarios.excluir(claims.sub);
  dep.logger.info({ rota: 'conta/excluida', status: 200, duracao_ms: 0 });
  return { tipo: 'excluida' };
}
