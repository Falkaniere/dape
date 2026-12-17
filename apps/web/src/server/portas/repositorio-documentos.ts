import type { Tx } from './executor-transacional';

export interface NovoDocumento {
  id: string;
  caminho: string;
  mime: string;
  bytes: number;
  sha256: string;
  apagarEm: Date;
}

export interface DocumentoGuardado {
  id: string;
  caminho: string;
  mime: string;
  status: string;
}

export interface RepositorioDocumentos {
  obter(tx: Tx, id: string): Promise<DocumentoGuardado | null>;
  marcarProcessado(tx: Tx, id: string): Promise<void>;
  /** Documento do próprio usuário com esse hash (a RLS limita ao dono). */
  buscarPorHash(tx: Tx, sha256: string): Promise<{ id: string } | null>;
  /** `false` se outro envio do mesmo arquivo ganhou a corrida (unique user_id + sha256). */
  inserir(tx: Tx, documento: NovoDocumento): Promise<boolean>;
}
