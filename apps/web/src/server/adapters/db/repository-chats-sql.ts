import type { Tx } from '../../ports/executor-transactional';
import type { MessageSaved, ChatProposal, RepositoryChats } from '../../ports/repository-chats';
import { sqlOf } from './with-user-transaction';

export class RepositoryChatsSql implements RepositoryChats {
  async chatCurrent(tx: Tx, idSeNew: string): Promise<string> {
    const sql = sqlOf(tx);
    const [existing] = await sql<{ id: string }[]>`select id from app.chats order by created_at desc limit 1`;
    if (existing) return existing.id;
    await sql`insert into app.chats (id) values (${idSeNew})`;
    return idSeNew;
  }

  async add(tx: Tx, m: MessageSaved & { chatId: string }): Promise<void> {
    await sqlOf(tx)`insert into app.messages (id, chat_id, role, text) values (${m.id}, ${m.chatId}, ${m.role}::app.role_message, ${m.text})`;
  }

  async last(tx: Tx, chatId: string, n: number): Promise<MessageSaved[]> {
    const lines = await sqlOf(tx)<MessageSaved[]>`
      select id, role::text as role, text from (
        select id, role, text, created_at from app.messages where chat_id = ${chatId} order by created_at desc, id desc limit ${n}
      ) t order by created_at asc, id asc`;
    return [...lines];
  }

  async messagesProposals(tx: Tx, messageIds: readonly string[]): Promise<ChatProposal[]> {
    if (messageIds.length === 0) return [];
    const lines = await sqlOf(tx)<{ id: string; message_id: string; status: ChatProposal['status']; data: unknown; entry_id: string | null }[]>`
      select id, message_id, status::text as status, data, entry_id from app.proposals
      where message_id = any(${messageIds as string[]}::uuid[]) order by created_at asc, id asc`;
    return lines.map((l) => ({ id: l.id, messageId: l.message_id, status: l.status, data: l.data, entryId: l.entry_id }));
  }
}
