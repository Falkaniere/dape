import type { Tx } from './executor-transacional';

export type LinhaExportada = Record<string, unknown>;

export interface LinhaDeLancamentoParaCsv {
  id: string;
  tipo: string;
  data: string;
  descricao: string;
  categoria: string | null;
  valor_centavos: number;
  valor_total_centavos: number;
  parcelas: number;
  origem: string;
  desfeito_em: string | null;
}

/** Leitura de TUDO o que pertence ao usuário da transação (a RLS é o filtro): base da exportação. */
export interface RepositorioExportacao {
  /** Tabelas do schema `app` com dono, descobertas no catálogo (nenhuma é esquecida quando o schema cresce). */
  tabelasDoUsuario(tx: Tx): Promise<string[]>;
  linhas(tx: Tx, tabela: string): Promise<LinhaExportada[]>;
  lancamentosParaCsv(tx: Tx): Promise<LinhaDeLancamentoParaCsv[]>;
}
