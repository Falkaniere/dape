import type { RequestCredentials } from '../get-request-user';
import { getRequestUser } from '../get-request-user';
import type { DbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { OperationRepository } from '../../ports/operation-repository';
import type { SessionVerifier } from '../../ports/session-verifier';
import type { ResponseHttp } from '../registry/handle-registry';
import { confirmProposal } from './confirm-proposal';
import type { ConfirmationDependencies } from './confirm-proposal';
import { CATEGORIES } from '../../validation/transaction-input';
import type { Category } from '../../validation/transaction-input';
import { TIED_MESSAGE, tiedTo } from './tied-transactions';
import { undoTransaction } from './undo-transaction';

export interface ProposalsHandlerDependencies extends ConfirmationDependencies {
  executor: DbTransactionExecutor;
  verifier: SessionVerifier;
  operation: OperationRepository;
}

const WITHOUT_SESSION: ResponseHttp = { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isCategory = (value: unknown): value is Category => (CATEGORIES as readonly unknown[]).includes(value);

/** POST /api/propostas/:id/confirmar */
export async function handleConfirmation(
  dep: ProposalsHandlerDependencies,
  req: { proposalId: string; body: { confirm_anyway?: boolean; idempotency_key?: string; category?: unknown } | null; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  if (!UUID.test(req.proposalId)) return { status: 404, body: { error: { field: 'id', message: 'Não encontrei isso.' } } };
  const key = req.body?.idempotency_key;
  if (key !== undefined && !UUID.test(key)) return { status: 422, body: { error: { field: 'idempotency_key', message: 'Falta a chave de idempotência (um UUID).' } } };
  const category = req.body?.category;
  if (category !== undefined && !isCategory(category)) return { status: 422, body: { error: { field: 'category', message: 'Escolha uma categoria da lista.' } } };

  return dep.executor.withUserDbTransaction(
    claims,
    async (tx): Promise<ResponseHttp> => {
      if (key !== undefined) {
        const previous = await dep.operation.findIdempotency(tx, key);
        if (previous) return { status: previous.status, body: { transaction_id: previous.resourceId, repeated: true } };
      }
      const r = await confirmProposal(dep, tx, req.proposalId, { confirmAnyway: req.body?.confirm_anyway === true, category });
      switch (r.type) {
        case 'not_found': return { status: 404, body: { error: { field: 'id', message: 'Não encontrei isso.' } } };
        case 'unavailable': return { status: 409, body: { error: { field: 'status', message: 'Essa proposta não está mais pendente.' } } };
        case 'missing_data': return { status: 422, body: { error: { field: r.fields[0] ?? 'data', message: 'Ainda faltam dados para confirmar.' }, missing: r.fields } };
        case 'duplicate': return { status: 409, body: { error: { field: 'duplicate', message: 'Parece que isso já foi lançado.' }, suspicions: r.suspicions } };
        case 'already_confirmed': return { status: 200, body: { transaction_id: r.transactionId, repeated: true } };
        case 'confirmed':
          if (key !== undefined) await dep.operation.recordIdempotency(tx, key, '/api/proposals/confirm', 201, r.transactionId);
          await dep.operation.recordEvent(tx, 'confirm', 'proposal', req.proposalId);
          return { status: 201, body: { transaction_id: r.transactionId } };
      }
    },
    { write: true },
  );
}

/** POST /api/lancamentos/:id/desfazer */
export async function handleUndo(
  dep: ProposalsHandlerDependencies,
  req: { transactionId: string; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  if (!UUID.test(req.transactionId)) return { status: 404, body: { error: { field: 'id', message: 'Não encontrei isso.' } } };
  return dep.executor.withUserDbTransaction(
    claims,
    async (tx): Promise<ResponseHttp> => {
      const { snapshot } = await dep.snapshot.load(tx);
      if (tiedTo(snapshot, req.transactionId) !== null) return { status: 409, body: { error: { field: 'id', message: TIED_MESSAGE } } };
      const r = await undoTransaction(dep, tx, req.transactionId);
      if (r === 'not_found') return { status: 404, body: { error: { field: 'id', message: 'Não encontrei isso.' } } };
      if (r === 'undone') await dep.operation.recordEvent(tx, 'undo', 'transaction', req.transactionId);
      return { status: 200, body: { undone: true, id: req.transactionId } };
    },
    { write: true },
  );
}
