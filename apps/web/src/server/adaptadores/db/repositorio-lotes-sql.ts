import type { Tx } from '../../portas/executor-transacional';
import type { PropostaDoLote, RepositorioLotes } from '../../portas/repositorio-lotes';
import { sqlDe } from './com-transacao-do-usuario';

export class RepositorioLotesSql implements RepositorioLotes {
  async criar(tx: Tx, l: { id: string; documentoId: string; origem: 'foto' | 'pdf' }): Promise<void> {
    await sqlDe(tx)`insert into app.lotes (id, documento_id, origem) values (${l.id}, ${l.documentoId}, ${l.origem})`;
  }

  async propostasDoLote(tx: Tx, loteId: string): Promise<PropostaDoLote[] | null> {
    const sql = sqlDe(tx);
    const [lote] = await sql`select id from app.lotes where id = ${loteId}`;
    if (!lote) return null;
    const linhas = await sql<{ id: string; status: PropostaDoLote['status']; campos: string[]; suspeita: boolean }[]>`
      select id, status::text as status, campos_faltantes as campos, suspeita_duplicata_de is not null as suspeita
      from app.propostas where lote_id = ${loteId} order by criado_em, id`;
    return linhas.map((l) => ({ id: l.id, status: l.status, camposFaltantes: l.campos, temSuspeitaDeDuplicata: l.suspeita }));
  }

  async descartar(tx: Tx, ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    await sqlDe(tx)`update app.propostas set status = 'descartada' where id = any(${ids as string[]}::uuid[]) and status = 'pendente'`;
  }

  async decidir(tx: Tx, loteId: string, quando: Date, apagarEm: Date): Promise<void> {
    const sql = sqlDe(tx);
    const [q, a] = [quando.toISOString(), apagarEm.toISOString()];
    await sql`update app.lotes set decidido_em = ${q}::timestamptz where id = ${loteId} and decidido_em is null`;
    await sql`update app.documentos set apagar_em = ${a}::timestamptz where id = (select documento_id from app.lotes where id = ${loteId}) and apagar_em > ${a}::timestamptz`;
  }
}
