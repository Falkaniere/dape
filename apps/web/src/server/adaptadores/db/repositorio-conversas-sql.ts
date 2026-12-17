import type { Tx } from '../../portas/executor-transacional';
import type { MensagemGuardada, PropostaDaConversa, RepositorioConversas } from '../../portas/repositorio-conversas';
import { sqlDe } from './com-transacao-do-usuario';

export class RepositorioConversasSql implements RepositorioConversas {
  async conversaAtual(tx: Tx, idSeNova: string): Promise<string> {
    const sql = sqlDe(tx);
    const [existente] = await sql<{ id: string }[]>`select id from app.conversas order by criado_em desc limit 1`;
    if (existente) return existente.id;
    await sql`insert into app.conversas (id) values (${idSeNova})`;
    return idSeNova;
  }

  async adicionar(tx: Tx, m: MensagemGuardada & { conversaId: string }): Promise<void> {
    await sqlDe(tx)`insert into app.mensagens (id, conversa_id, papel, texto) values (${m.id}, ${m.conversaId}, ${m.papel}::app.papel_mensagem, ${m.texto})`;
  }

  async ultimas(tx: Tx, conversaId: string, n: number): Promise<MensagemGuardada[]> {
    const linhas = await sqlDe(tx)<MensagemGuardada[]>`
      select id, papel::text as papel, texto from (
        select id, papel, texto, criado_em from app.mensagens where conversa_id = ${conversaId} order by criado_em desc, id desc limit ${n}
      ) t order by criado_em asc, id asc`;
    return [...linhas];
  }

  async propostasDasMensagens(tx: Tx, mensagemIds: readonly string[]): Promise<PropostaDaConversa[]> {
    if (mensagemIds.length === 0) return [];
    const linhas = await sqlDe(tx)<{ id: string; mensagem_id: string; status: PropostaDaConversa['status']; dados: unknown; lancamento_id: string | null }[]>`
      select id, mensagem_id, status::text as status, dados, lancamento_id from app.propostas
      where mensagem_id = any(${mensagemIds as string[]}::uuid[]) order by criado_em asc, id asc`;
    return linhas.map((l) => ({ id: l.id, mensagemId: l.mensagem_id, status: l.status, dados: l.dados, lancamentoId: l.lancamento_id }));
  }
}
