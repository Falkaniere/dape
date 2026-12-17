import type { Tx } from '../../portas/executor-transacional';
import type { LinhaDeLancamentoParaCsv, LinhaExportada, RepositorioExportacao } from '../../portas/repositorio-exportacao';
import { sqlDe } from './com-transacao-do-usuario';

export class RepositorioExportacaoSql implements RepositorioExportacao {
  async tabelasDoUsuario(tx: Tx): Promise<string[]> {
    const linhas = await sqlDe(tx)<{ tabela: string }[]>`
      select distinct c.table_name as tabela from information_schema.columns c
      join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
      where c.table_schema = 'app' and c.column_name = 'user_id' order by 1`;
    return linhas.map((l) => l.tabela);
  }

  async linhas(tx: Tx, tabela: string): Promise<LinhaExportada[]> {
    const sql = sqlDe(tx);
    // Só nomes que o próprio catálogo devolveu; o identificador é escapado pelo driver.
    const permitidas = await this.tabelasDoUsuario(tx);
    if (!permitidas.includes(tabela)) throw new Error('tabela fora da exportação');
    const linhas = await sql<LinhaExportada[]>`select * from app.${sql(tabela)}`;
    return linhas.map((l) => JSON.parse(JSON.stringify(l, (_k, v: unknown) => (typeof v === 'bigint' ? Number(v) : v))) as LinhaExportada);
  }

  async lancamentosParaCsv(tx: Tx): Promise<LinhaDeLancamentoParaCsv[]> {
    const linhas = await sqlDe(tx)<{
      id: string; tipo: string; data: string; descricao: string; categoria: string | null; valor_centavos: string; valor_total_centavos: string;
      parcelas: number; origem: string; desfeito_em: string | null;
    }[]>`
      select id, tipo::text as tipo, data::text as data, descricao, categoria, valor_centavos::text as valor_centavos,
             valor_total_centavos::text as valor_total_centavos, parcelas, origem::text as origem, desfeito_em::text as desfeito_em
      from app.lancamentos order by data, criado_em, id`;
    return linhas.map((l) => ({ ...l, valor_centavos: Number(l.valor_centavos), valor_total_centavos: Number(l.valor_total_centavos) }));
  }
}
