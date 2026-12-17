import type { Tx } from './executor-transacional';

export interface NovaProposta {
  id: string;
  dados: unknown;
  camposFaltantes: string[];
  suspeitaDuplicataDe: string | null;
  loteId?: string | null;
  mensagemId?: string | null;
}

export interface RepositorioPropostas {
  /** Grava a proposta como `pendente`: ela NÃO afeta o Mapa até ser confirmada. O dono vem da transação. */
  inserir(tx: Tx, proposta: NovaProposta): Promise<void>;
}
