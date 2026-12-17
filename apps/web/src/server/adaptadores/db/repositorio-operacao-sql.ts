import type { Tx } from '../../portas/executor-transacional';
import type { RegistroIdempotencia, RepositorioOperacao } from '../../portas/repositorio-operacao';
import { sqlDe } from './com-transacao-do-usuario';

/** Idempotência e auditoria via funções `security definer` (o authenticated só lê essas tabelas). */
export class RepositorioOperacaoSql implements RepositorioOperacao {
  async buscarIdempotencia(tx: Tx, chave: string): Promise<RegistroIdempotencia | null> {
    const [linha] = await sqlDe(tx)<{ status_http: number; recurso_id: string | null }[]>`
      select status_http, recurso_id from app.idempotencia where chave = ${chave}`;
    return linha ? { status: linha.status_http, recursoId: linha.recurso_id } : null;
  }

  async registrarIdempotencia(tx: Tx, chave: string, rota: string, status: number, recursoId: string | null): Promise<void> {
    await sqlDe(tx)`select * from app.registrar_idempotencia(${chave}::uuid, ${rota}, ${status}, ${recursoId}::uuid)`;
  }

  async registrarEvento(tx: Tx, acao: string, entidade: string, entidadeId: string | null): Promise<void> {
    await sqlDe(tx)`select app.registrar_evento(${acao}, ${entidade}, ${entidadeId}::uuid)`;
  }
}
