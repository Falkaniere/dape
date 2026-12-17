import type { Tx } from './executor-transacional';

export interface PropostaDoLote {
  id: string;
  status: 'pendente' | 'confirmada' | 'descartada' | 'expirada';
  camposFaltantes: string[];
  temSuspeitaDeDuplicata: boolean;
}

/** Lote = as propostas extraídas de um documento. Decidir o lote agenda o apagamento do arquivo (24 h). */
export interface RepositorioLotes {
  criar(tx: Tx, lote: { id: string; documentoId: string; origem: 'foto' | 'pdf' }): Promise<void>;
  /** Propostas do lote, só do usuário da transação. Lote inexistente (ou de outro usuário) → `null`. */
  propostasDoLote(tx: Tx, loteId: string): Promise<PropostaDoLote[] | null>;
  descartar(tx: Tx, propostaIds: readonly string[]): Promise<void>;
  /** Marca o lote como decidido e o documento para apagar em `apagarDocumentoEm`. */
  decidir(tx: Tx, loteId: string, quando: Date, apagarDocumentoEm: Date): Promise<void>;
}
