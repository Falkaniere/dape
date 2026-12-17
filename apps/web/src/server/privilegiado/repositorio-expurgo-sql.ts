import type { Sql } from 'postgres';
import type { DocumentoVencido, RepositorioExpurgo } from '../portas/repositorio-expurgo';

/** Consulta os documentos de todos os usuários como `service_role` (grants mínimos: select em documentos/lotes, update de status e apagado_em). */
export class RepositorioExpurgoSql implements RepositorioExpurgo {
  constructor(private readonly conexao: Sql) {}

  async vencidos(agora: Date): Promise<DocumentoVencido[]> {
    return this.conexao.begin(async (sql) => {
      await sql`set local role service_role`;
      const linhas = await sql<DocumentoVencido[]>`
        select d.id, d.caminho from app.documentos d
        where d.apagado_em is null
          and (d.apagar_em <= ${agora.toISOString()}::timestamptz
               or exists (select 1 from app.lotes l where l.user_id = d.user_id and l.documento_id = d.id
                          and l.decidido_em is not null and l.decidido_em <= ${agora.toISOString()}::timestamptz - interval '24 hours'))
        order by d.criado_em`;
      return [...linhas];
    }) as Promise<DocumentoVencido[]>;
  }

  async marcarApagados(ids: readonly string[], agora: Date): Promise<void> {
    if (ids.length === 0) return;
    await this.conexao.begin(async (sql) => {
      await sql`set local role service_role`;
      await sql`update app.documentos set status = 'apagado', apagado_em = ${agora.toISOString()}::timestamptz where id = any(${ids as string[]}::uuid[]) and apagado_em is null`;
    });
  }

  async expurgarRegistros(): Promise<Record<string, number>> {
    return this.conexao.begin(async (sql) => {
      await sql`set local role service_role`;
      const [r] = await sql<{ r: Record<string, number> }[]>`select app.expurgar_expirados() as r`;
      return r?.r ?? {};
    }) as Promise<Record<string, number>>;
  }
}
