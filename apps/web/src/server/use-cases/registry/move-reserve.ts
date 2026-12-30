import { z } from 'zod';
import { accountToday, cents, parseBrlAmount } from '@dape/core';
import { shortBrl } from '@/components/money';
import type { Clock } from '../../ports/clock';
import type { DbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { OperationRepository } from '../../ports/operation-repository';
import type { RegistryRepository } from '../../ports/registry-repository';
import type { SessionVerifier } from '../../ports/session-verifier';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ResponseHttp } from './handle-registry';

const schema = z.strictObject({
  idempotency_key: z.uuid(), reserve_account_id: z.uuid(), account_id: z.uuid(), amount_text: z.string(), direction: z.enum(['use', 'save']),
});

export interface MoveReserveDependencies {
  executor: DbTransactionExecutor;
  verifier: SessionVerifier;
  operation: OperationRepository;
  snapshot: ReaderSnapshot;
  repo: RegistryRepository;
  clock: Clock;
  ids: () => string;
}

const refuse = (status: number, field: string, message: string): ResponseHttp => ({ status, body: { error: { field, message } } });
const ROUTE = '/api/reserve/move';

/**
 * POST /api/reserve/move: money taken from the reserve or put in it. It becomes today's balance of both accounts, in one
 * transaction, computed here from what each one has.
 */
export async function handleMoveReserve(dep: MoveReserveDependencies, req: { body: unknown; credentials: RequestCredentials }): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return refuse(401, 'session', 'Entre de novo para continuar.');
  const parsed = schema.safeParse(req.body);
  const amount = parsed.success ? parseBrlAmount(parsed.data.amount_text) : null;
  if (!parsed.success || amount === null || !amount.ok || amount.value <= 0) return refuse(422, 'amount_text', 'Escreva o valor em reais.');
  const { idempotency_key: key, reserve_account_id: reserveId, account_id: accountId, direction } = parsed.data;

  return dep.executor.withUserDbTransaction(claims, async (tx): Promise<ResponseHttp> => {
    const previous = await dep.operation.findIdempotency(tx, key);
    if (previous !== null) return { status: previous.status, body: { id: previous.resourceId, repeated: true } };
    const { snapshot } = await dep.snapshot.load(tx);
    const reserve = snapshot.accounts.find((a) => a.id === reserveId && a.type === 'reserve');
    const account = snapshot.accounts.find((a) => a.id === accountId && a.type !== 'reserve');
    if (reserve === undefined || account === undefined) return refuse(404, 'account_id', 'Não encontrei essa conta.');
    const today = dep.clock.today();
    const reserved = accountToday(snapshot, reserveId, today);
    const held = accountToday(snapshot, accountId, today);
    if (reserved === null || held === null) return refuse(409, 'account_id', 'Informe o saldo das duas contas antes.');
    const source = direction === 'use' ? reserved : held;
    if (amount.value > source) return refuse(409, 'amount_text', `A ${direction === 'use' ? 'reserva' : 'conta'} tem ${shortBrl(source)}.`);

    const moved = direction === 'use' ? amount.value : -amount.value;
    const id = dep.ids();
    await dep.repo.insert(tx, { type: 'balances', id, accountId: reserveId, debtId: null, date: today, amount: cents(reserved - moved) });
    await dep.repo.insert(tx, { type: 'balances', id: dep.ids(), accountId, debtId: null, date: today, amount: cents(held + moved) });
    await dep.operation.recordIdempotency(tx, key, ROUTE, 201, id);
    await dep.operation.recordEvent(tx, 'create', 'balances', id);
    return { status: 201, body: { id } };
  }, { write: true });
}
