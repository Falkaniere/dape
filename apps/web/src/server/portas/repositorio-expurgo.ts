export interface DocumentoVencido {
  id: string;
  caminho: string;
}

/** Leitura e marcação de documentos vencidos de TODOS os usuários: só existe com privilégio de serviço. */
export interface RepositorioExpurgo {
  /** Vencidos: `apagar_em` passou, ou o lote foi decidido há mais de 24 h. Nunca devolve os já apagados. */
  vencidos(agora: Date): Promise<DocumentoVencido[]>;
  marcarApagados(ids: readonly string[], agora: Date): Promise<void>;
  /** Retenção das tabelas (`app.expurgar_expirados`): mensagens 90 dias, propostas vencidas, idempotência 30 dias, uso 12 meses. */
  expurgarRegistros(): Promise<Record<string, number>>;
}
