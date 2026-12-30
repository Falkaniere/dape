import { z } from 'zod';
import { parseDateText } from '@dape/core';
import type { ReferenceMonth } from '@dape/core';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { Tx } from '../../ports/db-transaction-executor';
import type { ResponseHttp } from '../registry/handle-registry';
import { transactionInputSchema } from '../../validation/transaction-input';
import type { ManualTransactionInput } from '../../validation/transaction-input';
import { resolveCategory } from '@/categories';
import { undoTransaction } from './undo-transaction';
import type { ProposalsHandlerDependencies } from './proposals-handler';
import { REGISTERED_MESSAGE, matchesForScreen, registryAnswerSchema } from './registry-question';
import { TIED_MESSAGE, tiedTo } from './tied-transactions';
import { recordManualTransaction } from './record-manual-transaction';
import type { ManualResult } from './record-manual-transaction';

const schema = transactionInputSchema.extend({
  idempotency_key: z.uuid(), confirm_anyway: z.boolean().optional(), replaces_proposal_id: z.uuid().optional(), replaces_transaction_id: z.uuid().optional(),
  category: z.string().nullable(), registry: registryAnswerSchema.optional(),
});

/** Aborts the transaction (rollback) without storing an orphan proposal when there is a duplicate or data is missing. */
class Abort extends Error {
  constructor(readonly response: ResponseHttp) {
    super('abort');
  }
}

function response(r: ManualResult): ResponseHttp {
  switch (r.type) {
    case 'created': return { status: 201, body: { transaction_id: r.transactionId, summary: r.summary, effects: r.effects } };
    case 'missing': return { status: 422, body: { error: { field: r.missing[0]?.field ?? 'data', message: r.missing[0]?.question ?? '' }, missing: r.missing, summary: r.summary } };
    case 'duplicate': return { status: 409, body: { error: { field: 'duplicate', message: 'Parece que isso já foi lançado.' }, suspicions: r.suspicions } };
    case 'registered': return { status: 409, body: { error: { field: 'registered', message: REGISTERED_MESSAGE }, matches: matchesForScreen(r.matches) } };
    case 'unavailable': return { status: 409, body: { error: { field: 'status', message: 'Não foi possível confirmar agora.' } } };
  }
}

/** Correction of a chat proposal: only a pending one can be replaced, so the same purchase never counts twice. */
async function lockReplaced(dep: ProposalsHandlerDependencies, tx: Tx, id: string): Promise<void> {
  const replaced = await dep.proposals.lock(tx, id);
  if (replaced?.status !== 'pending') {
    throw new Abort({ status: 409, body: { error: { field: 'replaces_proposal_id', message: 'Essa proposta não está mais pendente. Recarregue a conversa.' } } });
  }
}

async function discardReplaced(dep: ProposalsHandlerDependencies, tx: Tx, id: string): Promise<void> {
  const siblings = await dep.proposals.siblingReceivables(tx, id);
  await dep.proposals.discard(tx, [id, ...siblings.map((s) => s.id)]);
}

const replaceRefusal = (message: string): Abort => new Abort({ status: 409, body: { error: { field: 'replaces_transaction_id', message } } });

/**
 * Correction of a recorded transaction: the old one is undone and the new one recorded, together or not at all.
 * Returns the statement the old one was on while the date and the card stay the same: it may have been read from the statement.
 */
async function undoReplaced(dep: ProposalsHandlerDependencies, tx: Tx, id: string, input: ManualTransactionInput): Promise<ReferenceMonth | null> {
  const { snapshot: s } = await dep.snapshot.load(tx);
  const old = s.transactions.find((t) => t.id === id);
  if (old !== undefined && (old.type !== 'expense' || old.nInstallments > 1)) throw replaceRefusal('Esse lançamento não pode ser corrigido. Desfaça e lance de novo.');
  if (tiedTo(s, id) !== null) throw replaceRefusal(TIED_MESSAGE);
  if ((await undoTransaction(dep, tx, id)) !== 'undone') throw replaceRefusal('Esse lançamento não existe mais. Recarregue a tela.');
  await dep.operation.recordEvent(tx, 'undo', 'transaction', id);
  const date = parseDateText(input.date_text ?? '', dep.clock.today(), 'past');
  const same = old !== undefined && old.cardId === input.payment_method_id && date.ok && date.value === old.date;
  return same ? (s.installments.find((i) => i.transactionId === id)?.referenceMonth ?? null) : null;
}

/** POST /api/transactions (manual form). Double click on "Salvar" creates 1 transaction (same `idempotency_key`). */
export async function handleManualTransaction(
  dep: ProposalsHandlerDependencies,
  req: { body: unknown; credentials: RequestCredentials; headerKey: string | null },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };

  const raw = typeof req.body === 'object' && req.body !== null && req.headerKey !== null && !('idempotency_key' in req.body)
    ? { ...req.body, idempotency_key: req.headerKey } : req.body;
  const parse = schema.safeParse(raw);
  if (!parse.success) {
    const issue = parse.error.issues[0];
    const field = issue?.code === 'unrecognized_keys' ? (issue.keys[0] ?? 'body') : String(issue?.path[0] ?? 'body');
    return { status: 422, body: { error: { field, message: issue?.code === 'unrecognized_keys' ? `O campo "${field}" não é aceito.` : `Confira o campo "${field}".` } } };
  }
  const { idempotency_key: key, confirm_anyway: anyway, replaces_proposal_id: replacedId, replaces_transaction_id: replacedTransactionId, registry, ...fields } = parse.data;
  const input: ManualTransactionInput = { ...fields, category: fields.category === null ? null : resolveCategory(fields.category) };

  try {
    return await dep.executor.withUserDbTransaction(
      claims,
      async (tx): Promise<ResponseHttp> => {
        const previous = await dep.operation.findIdempotency(tx, key);
        if (previous !== null) return { status: 200, body: { transaction_id: previous.resourceId, repeated: true } };
        if (replacedId !== undefined) await lockReplaced(dep, tx, replacedId);
        const statementMonth = replacedTransactionId === undefined ? null : await undoReplaced(dep, tx, replacedTransactionId, input);
        const r = await recordManualTransaction(dep, tx, input, { confirmAnyway: anyway === true, statementMonth, registry });
        if (r.type !== 'created') throw new Abort(response(r));
        if (replacedId !== undefined) await discardReplaced(dep, tx, replacedId);
        await dep.operation.recordIdempotency(tx, key, '/api/transactions', 201, r.transactionId);
        await dep.operation.recordEvent(tx, 'create', 'transaction', r.transactionId);
        return response(r);
      },
      { write: true },
    );
  } catch (error) {
    if (error instanceof Abort) return error.response;
    throw error;
  }
}
