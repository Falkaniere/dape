import type { Snapshot } from '@dape/core';
import type { Tx } from './executor-transacional';

export interface LeitorDeSnapshot {
  /** Retrato dos dados do usuário da transação (só lançamentos vigentes) e a `versao_dados` que o descreve. */
  carregar(tx: Tx): Promise<{ snapshot: Snapshot; versaoDados: number }>;
}

export interface RepositorioSnapshot extends LeitorDeSnapshot {
  /** Só a `versao_dados` (barata): base do ETag, sem carregar o snapshot. */
  versaoDados(tx: Tx): Promise<number>;
}
