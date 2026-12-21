import type { RequestCredentials } from '../request-get-user';
import { requestGetUser } from '../request-get-user';
import type { ExecutorTransactional } from '../../ports/executor-transactional';
import type { RepositoryOperation } from '../../ports/repository-operation';
import type { VerifierSession } from '../../ports/verifier-session';
import type { ResponseHttp } from '../registries/handle-registry';
import { confirmProposal } from './confirm-proposal';
import type { ConfirmationDependencies } from './confirm-proposal';
import { undoEntry } from './undo-entry';

export interface ProposalsGateDependencies extends ConfirmationDependencies {
  executor: ExecutorTransactional;
  verifier: VerifierSession;
  operation: RepositoryOperation;
}

const WITHOUT_SESSION: ResponseHttp = { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** POST /api/propostas/:id/confirmar */
export async function handleConfirmation(
  dep: ProposalsGateDependencies,
  req: { proposalId: string; body: { confirm_anyway?: boolean; idempotency_key?: string } | null; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await requestGetUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  if (!UUID.test(req.proposalId)) return { status: 404, body: { error: { field: 'id', message: 'Não encontrei isso.' } } };
  const key = req.body?.idempotency_key;
  if (key !== undefined && !UUID.test(key)) return { status: 422, body: { error: { field: 'idempotency_key', message: 'Falta a chave de idempotência (um UUID).' } } };

  return dep.executor.withUserTransaction(
    claims,
    async (tx): Promise<ResponseHttp> => {
      if (key !== undefined) {
        const previous = await dep.operation.findIdempotency(tx, key);
        if (previous) return { status: previous.status, body: { entry_id: previous.resourceId, repeated: true } };
      }
      const r = await confirmProposal(dep, tx, req.proposalId, { confirmAnyway: req.body?.confirm_anyway === true });
      switch (r.type) {
        case 'not_found': return { status: 404, body: { error: { field: 'id', message: 'Não encontrei isso.' } } };
        case 'unavailable': return { status: 409, body: { error: { field: 'status', message: 'Essa proposta não está mais pendente.' } } };
        case 'missing_data': return { status: 422, body: { error: { field: r.fields[0] ?? 'data', message: 'Ainda faltam dados para confirmar.' }, missing: r.fields } };
        case 'duplicate': return { status: 409, body: { error: { field: 'duplicate', message: 'Parece que isso já foi lançado.' }, suspicious: r.suspicious } };
        case 'already_confirmed': return { status: 200, body: { entry_id: r.entryId, repeated: true } };
        case 'confirmed':
          if (key !== undefined) await dep.operation.recordIdempotency(tx, key, '/api/proposals/confirm', 201, r.entryId);
          await dep.operation.recordEvent(tx, 'confirm', 'proposal', req.proposalId);
          return { status: 201, body: { entry_id: r.entryId } };
      }
    },
    { write: true },
  );
}

/** POST /api/lancamentos/:id/desfazer */
export async function handleUndo(
  dep: ProposalsGateDependencies,
  req: { entryId: string; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await requestGetUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  if (!UUID.test(req.entryId)) return { status: 404, body: { error: { field: 'id', message: 'Não encontrei isso.' } } };
  return dep.executor.withUserTransaction(
    claims,
    async (tx): Promise<ResponseHttp> => {
      const r = await undoEntry(dep, tx, req.entryId);
      if (r === 'not_found') return { status: 404, body: { error: { field: 'id', message: 'Não encontrei isso.' } } };
      if (r === 'undone') await dep.operation.recordEvent(tx, 'undo', 'entry', req.entryId);
      return { status: 200, body: { undone: true, id: req.entryId } };
    },
    { write: true },
  );
}
