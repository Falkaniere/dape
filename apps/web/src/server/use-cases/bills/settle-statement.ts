import { z } from 'zod';
import { nationalBankHolidays, statementDepartures } from '@dape/core';
import type { Cents, CivilDate, Snapshot } from '@dape/core';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ProposalsHandlerDependencies } from '../proposals/proposals-handler';
import type { ResponseHttp } from '../registry/handle-registry';

const schema = z.strictObject({ id: z.uuid(), settled: z.boolean() });

const refuse = (status: number, field: string, message: string): ResponseHttp => ({ status, body: { error: { field, message } } });

/** What was paid of a closed statement that still has something owed; null when there is nothing to settle this way. */
function partlyPaid(s: Snapshot, id: string, today: CivilDate): Cents | null {
  const statement = s.statements.find((f) => f.id === id);
  if (statement === undefined || statement.closesAt >= today) return null;
  const leaves = statementDepartures(s, nationalBankHolidays)(statement.cardId, statement.referenceMonth);
  const paidAfterClosing = s.transactions.some((t) => t.type === 'statement_payment' && t.statementId === id && t.date > statement.closesAt);
  return leaves !== null && leaves.owed > 0 && paidAfterClosing ? leaves.advance : null;
}

/**
 * POST /api/bills/settled-statements: the user says that nothing else is owed in a partly paid statement, because the bank
 * charged less or the rest is already recorded in another one. No money leaves and no entry changes. `settled: false` takes it back.
 */
export async function handleSettleStatement(dep: ProposalsHandlerDependencies, req: { body: unknown; credentials: RequestCredentials }): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return refuse(401, 'session', 'Entre de novo para continuar.');
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return refuse(422, 'id', 'Escolha uma fatura da lista.');
  const { id, settled } = parsed.data;

  return dep.executor.withUserDbTransaction(claims, async (tx): Promise<ResponseHttp> => {
    const { snapshot } = await dep.snapshot.load(tx);
    const statement = snapshot.statements.find((f) => f.id === id);
    const charged = settled ? (partlyPaid(snapshot, id, dep.clock.today()) ?? statement?.reportedTotal ?? null) : null;
    if (statement === undefined || (settled && charged === null)) return refuse(409, 'id', 'Essa fatura mudou. Recarregue a página.');
    if (charged !== statement.reportedTotal) {
      await dep.transactions.setReportedTotal(tx, id, charged);
      await dep.operation.recordEvent(tx, 'update', 'statement', id);
    }
    return { status: 200, body: { id, settled } };
  }, { write: true });
}
