import { z } from 'zod';
import { habitsText } from '@/components/spending/habits-wording';
import type { BatchesRepository } from '../../ports/batches-repository';
import type { Clock } from '../../ports/clock';
import type { ConversationsRepository } from '../../ports/conversations-repository';
import type { DbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { SessionVerifier } from '../../ports/session-verifier';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import { recordedStatement } from '../documents/pay-statement';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ResponseHttp } from '../registry/handle-registry';
import { getHabits } from './get-habits';

export interface AnnounceHabitsDependencies {
  executor: DbTransactionExecutor;
  verifier: SessionVerifier;
  batches: Pick<BatchesRepository, 'batchProposals'>;
  conversations: Pick<ConversationsRepository, 'currentConversation' | 'add' | 'last'>;
  snapshot: ReaderSnapshot;
  clock: Pick<Clock, 'today'>;
  ids: () => string;
}

const schema = z.strictObject({ batch_ids: z.array(z.uuid()).min(1).max(12) });

/**
 * POST /api/spending/habits: after the statements were read, the Conversa says what they show. Written by code.
 * It is a `system` message: the AI never gets it as something it said, and reads the numbers again when asked.
 */
export async function announceHabits(dep: AnnounceHabitsDependencies, req: { body: unknown; credentials: RequestCredentials }): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return { status: 422, body: { error: { field: 'batch_ids', message: 'Não encontrei essas faturas.' } } };
  return dep.executor.withUserDbTransaction(claims, async (tx): Promise<ResponseHttp> => {
    const cards = new Set<string>();
    for (const id of parsed.data.batch_ids) {
      const read = recordedStatement((await dep.batches.batchProposals(tx, id)) ?? []);
      if (read !== null) cards.add(read.cardId);
    }
    if (cards.size === 0) return { status: 404, body: { error: { field: 'batch_ids', message: 'Nenhum lançamento dessas faturas foi anotado.' } } };
    const { snapshot } = await dep.snapshot.load(tx);
    const text = habitsText(getHabits(snapshot, dep.clock.today(), cards));
    const conversationId = await dep.conversations.currentConversation(tx, dep.ids());
    // The answer may have been lost after the message was stored: trying again must not repeat it.
    const [latest] = await dep.conversations.last(tx, conversationId, 1);
    if (latest?.role !== 'system' || latest.text !== text) await dep.conversations.add(tx, { id: dep.ids(), conversationId, role: 'system', text });
    return { status: 200, body: { text } };
  }, { write: true });
}
