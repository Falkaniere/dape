import type { Tx } from './executor-transacional';

export interface RegistroIdempotencia {
  status: number;
  recursoId: string | null;
}

/** Idempotência e auditoria, sempre por funções `security definer` do banco. */
export interface RepositorioOperacao {
  buscarIdempotencia(tx: Tx, chave: string): Promise<RegistroIdempotencia | null>;
  registrarIdempotencia(tx: Tx, chave: string, rota: string, status: number, recursoId: string | null): Promise<void>;
  registrarEvento(tx: Tx, acao: string, entidade: string, entidadeId: string | null): Promise<void>;
}
