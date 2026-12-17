import type { Snapshot } from '@dape/core';
import type { Tx } from './executor-transacional';

export interface RepositorioSnapshot {
  /** Retrato dos dados do usuário da transação (só lançamentos vigentes) e a `versao_dados` que o descreve. */
  carregar(tx: Tx): Promise<{ snapshot: Snapshot; versaoDados: number }>;
}
