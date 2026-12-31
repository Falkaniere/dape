import { z } from 'zod';
import { billTerms, changeableMonths, parseBrlAmount, referenceMonth, sameTerms } from '@dape/core';
import type { BillChangesRepository } from '../../ports/bill-changes-repository';
import type { Clock } from '../../ports/clock';
import type { DbTransactionExecutor } from '../../ports/db-transaction-executor';
import type { OperationRepository } from '../../ports/operation-repository';
import type { SessionVerifier } from '../../ports/session-verifier';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ResponseHttp } from '../registry/handle-registry';

const schema = z.strictObject({
  idempotency_key: z.uuid(), id: z.uuid(), description: z.string().trim().min(1).max(120), amount_text: z.string(),
  due_day: z.number().int().min(1).max(31), from_month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
});

export interface EditBillDependencies {
  executor: DbTransactionExecutor;
  verifier: SessionVerifier;
  operation: OperationRepository;
  snapshot: ReaderSnapshot;
  changes: BillChangesRepository;
  clock: Clock;
  ids: () => string;
}

const ROUTE = '/api/bills/changes';
const FIELD_MESSAGES: Readonly<Record<string, string>> = {
  description: 'Dê um nome de 1 a 120 caracteres.',
  due_day: 'O dia de vencimento precisa estar entre 1 e 31.',
};

const refuse = (status: number, field: string, message: string): ResponseHttp => ({ status, body: { error: { field, message } } });

/** POST /api/bills/changes: a new name, and a new amount or day from a month on. The months before it, and what was paid, stay. */
export async function handleEditBill(dep: EditBillDependencies, req: { body: unknown; credentials: RequestCredentials }): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return refuse(401, 'session', 'Entre de novo para continuar.');
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? 'body');
    return refuse(422, field, FIELD_MESSAGES[field] ?? 'Confira o nome, o valor e o dia.');
  }
  const { idempotency_key: key, id, description, amount_text: amountText, due_day: dueDay } = parsed.data;
  const from = referenceMonth(parsed.data.from_month);
  const amount = parseBrlAmount(amountText);
  if (!amount.ok || amount.value <= 0) return refuse(422, 'amount_text', 'Não entendi esse valor. Use algo como 84,90 ou 1.800.');
  const terms = { amount: amount.value, dueDay };

  return dep.executor.withUserDbTransaction(claims, async (tx): Promise<ResponseHttp> => {
    const previous = await dep.operation.findIdempotency(tx, key);
    if (previous !== null) return { status: previous.status, body: { id: previous.resourceId, repeated: true } };
    const { snapshot } = await dep.snapshot.load(tx);
    const bill = snapshot.bills.find((b) => b.id === id);
    if (bill === undefined) return refuse(404, 'id', 'Não encontrei essa conta.');
    if (!changeableMonths(snapshot, bill, dep.clock.today()).includes(from)) return refuse(409, 'from_month', 'Esse mês já foi pago ou já passou. Recarregue a página e escolha outro.');

    if (bill.description !== description) await dep.changes.rename(tx, id, description);
    // Saving only a new name must not replace a change scheduled for later.
    if (!sameTerms(billTerms(bill, from), terms)) await dep.changes.insert(tx, { id: dep.ids(), billId: id, from, ...terms });
    await dep.operation.recordIdempotency(tx, key, ROUTE, 200, id);
    await dep.operation.recordEvent(tx, 'update', 'bill', id);
    return { status: 200, body: { id } };
  }, { write: true });
}
