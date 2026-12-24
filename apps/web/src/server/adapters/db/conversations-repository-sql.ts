import type { Tx } from '../../ports/db-transaction-executor';
import type { StoredMessage, ConversationProposal, ConversationsRepository } from '../../ports/conversations-repository';
import { sqlOf } from './with-user-db-transaction';

export class ConversationsRepositorySql implements ConversationsRepository {
  async currentConversation(tx: Tx, idIfNew: string): Promise<string> {
    const sql = sqlOf(tx);
    const [existing] = await sql<{ id: string }[]>`select id from app.conversations order by created_at desc limit 1`;
    if (existing) return existing.id;
    await sql`insert into app.conversations (id) values (${idIfNew})`;
    return idIfNew;
  }

  async add(tx: Tx, m: StoredMessage & { conversationId: string }): Promise<void> {
    await sqlOf(tx)`insert into app.messages (id, conversation_id, role, text) values (${m.id}, ${m.conversationId}, ${m.role}::app.message_role, ${m.text})`;
  }

  async last(tx: Tx, conversationId: string, n: number): Promise<StoredMessage[]> {
    const lines = await sqlOf(tx)<StoredMessage[]>`
      select id, role::text as role, text from (
        select id, role, text, created_at from app.messages where conversation_id = ${conversationId} order by created_at desc, id desc limit ${n}
      ) t order by created_at asc, id asc`;
    return [...lines];
  }

  /** Once confirmed, the category comes from the transaction: the person may have changed it on the card. */
  async messagesProposals(tx: Tx, messageIds: readonly string[]): Promise<ConversationProposal[]> {
    if (messageIds.length === 0) return [];
    const lines = await sqlOf(tx)<{ id: string; message_id: string; status: ConversationProposal['status']; data: unknown; missing_fields: string[]; transaction_id: string | null }[]>`
      select p.id, p.message_id, p.status::text as status, p.missing_fields, p.transaction_id,
             case when t.id is null then p.data else p.data || jsonb_build_object('category', t.category) end as data
        from app.proposals p left join app.transactions t on t.id = p.transaction_id
       where p.message_id = any(${messageIds as string[]}::uuid[]) order by p.created_at asc, p.id asc`;
    return lines.map((l) => ({ id: l.id, messageId: l.message_id, status: l.status, data: l.data, missingFields: l.missing_fields, transactionId: l.transaction_id }));
  }
}
