import { z } from 'zod';
import { ZERO, add, civilDate, detectDuplicates, formatBrDate, formatBrl, hasClosed, nationalBankHolidays, parseBrlAmount, referenceMonthOf, statementDepartures } from '@dape/core';
import type { Cents, CivilDate, Payable, Snapshot } from '@dape/core';
import type { Tx } from '../../ports/db-transaction-executor';
import { getRequestUser } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ProposalsHandlerDependencies } from '../proposals/proposals-handler';
import { recordManualTransaction } from '../proposals/record-manual-transaction';
import type { ResponseHttp } from '../registry/handle-registry';
import { payableMonths } from './get-bills';

const schema = z.strictObject({
  idempotency_key: z.uuid(), kind: z.enum(['bill', 'statement', 'debt']), id: z.uuid(), reference_month: z.string().regex(/^\d{4}-\d{2}$/),
  amount_text: z.string(), date: z.iso.date(), account_id: z.uuid(), confirm_anyway: z.boolean().optional(),
  /** Only for a statement paid with less than the app calculates: the bank charged just this. Otherwise the rest stays owed. */
  settles: z.boolean().optional(),
});
type Payment = z.infer<typeof schema>;

/** Paying a statement or a debt is not a new expense. */
const RECORDED_AS = { bill: 'expense', statement: 'statement_payment', debt: 'debt_payment' } as const;

const refuse = (status: number, field: string, message: string): ResponseHttp => ({ status, body: { error: { field, message } } });

/** Rolls the request back: a refused payment leaves no proposal behind. */
class Refused extends Error {
  constructor(readonly response: ResponseHttp) {
    super('refused');
  }
}

function findPayable(s: Snapshot, today: CivilDate, { kind, id, reference_month: month }: Payment): Payable | undefined {
  const { previous, current, next } = payableMonths(s, today);
  return [...previous.unpaid, ...current.unpaid, ...next.unpaid].find((p) => p.canPay && p.kind === kind && p.id === id && p.referenceMonth === month);
}

/** A Pix already recorded as an expense may be this same payment. The bills are compared by the common path, as expenses. */
function similarExpenses(s: Snapshot, payment: Payment, date: CivilDate): string[] {
  const amount = parseBrlAmount(payment.amount_text);
  if (payment.kind === 'bill' || !amount.ok) return [];
  const expenses = s.transactions.filter((t) => t.type === 'expense');
  return detectDuplicates({ amount: amount.value, date, accountId: payment.account_id, cardId: null, source: 'manual', externalId: null, installment: null }, expenses, [])
    .flatMap(({ transactionId }) => expenses.filter((t) => t.id === transactionId).map((t) => `"${t.description}" de ${formatBrl(t.totalAmount)} em ${formatBrDate(t.date)}`));
}

/** All that was paid of a statement when the user says that a smaller payment settled it; null when they did not. */
function chargedByBank(s: Snapshot, item: Payable, payment: Payment): Cents | null {
  const amount = parseBrlAmount(payment.amount_text);
  const statement = s.statements.find((f) => f.id === item.id);
  if (item.kind !== 'statement' || payment.settles !== true || statement === undefined || !amount.ok || amount.value >= item.amount) return null;
  return add(statementDepartures(s, nationalBankHolidays)(statement.cardId, statement.referenceMonth)?.advance ?? ZERO, amount.value);
}

const alreadyThere = (suspicions: string[]): ResponseHttp =>
  ({ status: 409, body: { error: { field: 'duplicate', message: 'Parece que esse pagamento já foi lançado.' }, suspicions } });

async function record(dep: ProposalsHandlerDependencies, tx: Tx, item: Payable, payment: Payment): Promise<ResponseHttp> {
  const { snapshot: s } = await dep.snapshot.load(tx);
  const date = civilDate(payment.date);
  const closesAt = item.kind === 'statement' ? s.statements.find((f) => f.id === item.id)?.closesAt : undefined;
  if (closesAt !== undefined && !hasClosed(closesAt, date)) return refuse(422, 'date', `Essa fatura fechou em ${formatBrDate(closesAt)}. Escolha esse dia ou um depois.`);
  if (item.kind === 'debt' && referenceMonthOf(date) !== item.referenceMonth) return refuse(422, 'date', 'Esse é o pagamento deste mês. Escolha um dia deste mês.');
  if (!s.accounts.some((a) => a.id === payment.account_id)) return refuse(422, 'account_id', 'Escolha a conta de onde saiu o dinheiro.');
  const similar = payment.confirm_anyway === true ? [] : similarExpenses(s, payment, date);
  if (similar.length > 0) return alreadyThere(similar);

  const r = await recordManualTransaction(dep, tx, {
    type: RECORDED_AS[payment.kind], amount_text: payment.amount_text, description: item.kind === 'statement' ? `Fatura ${item.name}`.trim() : item.name,
    date_text: formatBrDate(date), payment_method_id: payment.account_id, destination_id: null, installments_text: null, interest_text: null, category: null,
    reversed_transaction_id: null, link_id: item.id, nickname_counterpart: null,
  }, { confirmAnyway: payment.confirm_anyway === true, ...(item.kind === 'bill' && { linkMonth: item.referenceMonth }) });
  const charged = chargedByBank(s, item, payment);
  switch (r.type) {
    case 'created':
      if (charged !== null) await dep.transactions.setReportedTotal(tx, item.id, charged);
      await dep.operation.recordIdempotency(tx, payment.idempotency_key, '/api/bills/payments', 201, r.transactionId);
      await dep.operation.recordEvent(tx, 'create', 'transaction', r.transactionId);
      return { status: 201, body: { transaction_id: r.transactionId } };
    case 'missing': return refuse(422, r.missing[0]?.field ?? 'data', r.missing[0]?.question ?? 'Confira os dados.');
    case 'duplicate': return alreadyThere(r.suspicions);
    case 'registered':
    case 'unavailable': return refuse(409, 'status', 'Não foi possível anotar agora.');
  }
}

/** POST /api/bills/payments: the user says a bill, a closed statement or a planned debt payment is paid. */
export async function handlePayItem(dep: ProposalsHandlerDependencies, req: { body: unknown; credentials: RequestCredentials }): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return refuse(401, 'session', 'Entre de novo para continuar.');
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return refuse(422, String(parsed.error.issues[0]?.path[0] ?? 'body'), 'Confira o valor, o dia e a conta.');
  const payment = parsed.data;
  const today = dep.clock.today();
  if (payment.date > today) return refuse(422, 'date', 'Anote só o que já foi pago: escolha hoje ou um dia que já passou.');

  try {
    return await dep.executor.withUserDbTransaction(
      claims,
      async (tx): Promise<ResponseHttp> => {
        const previous = await dep.operation.findIdempotency(tx, payment.idempotency_key);
        if (previous !== null) return { status: 200, body: { transaction_id: previous.resourceId, repeated: true } };
        const item = findPayable((await dep.snapshot.load(tx)).snapshot, today, payment);
        if (item === undefined) return refuse(409, 'id', 'Essa conta mudou ou já está paga. Recarregue a página.');
        const response = await record(dep, tx, item, payment);
        if (response.status !== 201) throw new Refused(response);
        return response;
      },
      { write: true },
    );
  } catch (error) {
    if (error instanceof Refused) return error.response;
    throw error;
  }
}
