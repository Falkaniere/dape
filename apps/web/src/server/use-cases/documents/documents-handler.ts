import { z } from 'zod';
import { resolveCategory } from '@/categories';
import type { CivilDate, ReferenceMonth } from '@dape/core';
import { getRequestUser, extractTokenRequest } from '../get-request-user';
import type { RequestCredentials } from '../get-request-user';
import type { ResponseHttp } from '../registry/handle-registry';
import type { SessionVerifier } from '../../ports/session-verifier';
import { registryAnswerSchema } from '../proposals/registry-question';
import { decideBatch } from './decide-batch';
import type { Decision, DecisionDependencies } from './decide-batch';
import { assignPaymentMethod } from './assign-payment-method';
import { reopenBatch } from './reopen-batch';
import type { ReopenDependencies } from './reopen-batch';
import { payStatement } from './pay-statement';
import type { PayStatementDependencies } from './pay-statement';
import { statementsToConfirm } from './statements-to-confirm';
import { processDocument } from './process-document';
import type { ProcessingDependencies } from './process-document';

export interface DocumentsHandlerDependencies {
  verifier: SessionVerifier;
  processing: ProcessingDependencies;
  decision: DecisionDependencies;
  statement: PayStatementDependencies;
  reopening: ReopenDependencies;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const WITHOUT_SESSION: ResponseHttp = { status: 401, body: { error: { field: 'session', message: 'Entre de novo para continuar.' } } };
const NOT_FOUND: ResponseHttp = { status: 404, body: { error: { field: 'id', message: 'Não encontrei isso.' } } };
const NEW_DUPLICATES = 'Algumas linhas parecem com lançamentos anotados enquanto você revisava. Deixei essas desmarcadas: confira antes de anotar.';
const REGISTRY_QUESTIONS = 'Falta dizer se alguma linha marcada é uma conta ou renda que você já cadastrou.';
/** Far above any statement: an unchecked line is discarded, so nobody should have to uncheck lines to fit. */
const MAX_CHOSEN_LINES = 5000;
const bodyProcess = z.strictObject({ payment_method_id: z.string().nullable(), statement_month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).nullish() });
const bodyPaymentMethod = z.strictObject({ payment_method_id: z.string().regex(UUID) });
/** `on_due_date`: it was paid in its time; `pay_on`: it will be, that day. Neither: paid today. */
const bodyPaid = z.union([z.strictObject({ on_due_date: z.literal(true) }), z.strictObject({ pay_on: z.iso.date().optional() })]);
const batchIds = z.array(z.string().regex(UUID)).min(1).max(12);
const chosenLines = z.array(z.string().regex(UUID)).max(MAX_CHOSEN_LINES);
const registryAnswers = z.array(z.strictObject({ proposal_id: z.string().regex(UUID), registry: registryAnswerSchema })).max(MAX_CHOSEN_LINES);
/** As long as the column of the nickname takes. */
const thirdParties = z.array(z.strictObject({ proposal_id: z.string().regex(UUID), nickname: z.string().trim().min(1).max(60) })).max(MAX_CHOSEN_LINES);
const categories = z.array(z.strictObject({ proposal_id: z.string().regex(UUID), category: z.string().transform((text, ctx) => {
  const category = resolveCategory(text);
  if (category === null) ctx.addIssue({ code: 'custom', message: 'Not a category' });
  return category ?? z.NEVER;
}) })).max(MAX_CHOSEN_LINES);
const bodyDecide = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('all') }),
  z.strictObject({ mode: z.literal('discard') }),
  z.strictObject({ mode: z.literal('selected'), ids: chosenLines, acknowledged_duplicates: chosenLines.optional(), registry_answers: registryAnswers.optional(), third_parties: thirdParties.optional(), categories: categories.optional() }),
]);

/** POST /api/documents/:id/process. An AI failure is 200 with `type: failure` (the screen opens the manual form). */
export async function handleProcessing(
  dep: DocumentsHandlerDependencies,
  req: { documentId: string; body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  const token = extractTokenRequest(req.credentials);
  if (claims === null || token === null) return WITHOUT_SESSION;
  if (!UUID.test(req.documentId)) return NOT_FOUND;
  const body = bodyProcess.safeParse(req.body ?? { payment_method_id: null });
  if (!body.success) return { status: 422, body: { error: { field: 'payment_method_id', message: 'Escolha a conta ou o cartão do documento.' } } };
  const r = await processDocument(dep.processing, claims, token, { documentId: req.documentId, paymentMethodId: body.data.payment_method_id, statementMonth: (body.data.statement_month ?? null) as ReferenceMonth | null });
  return r.type === 'not_found' ? NOT_FOUND : { status: 200, body: r };
}

/** POST /api/lotes/:id/decidir. */
export async function handleBatchDecision(
  dep: DocumentsHandlerDependencies,
  req: { batchId: string; body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  if (!UUID.test(req.batchId)) return NOT_FOUND;
  const body = bodyDecide.safeParse(req.body);
  if (!body.success) return { status: 422, body: { error: { field: 'mode', message: 'Escolha confirmar todas, confirmar selecionadas ou descartar.' } } };
  const decision: Decision = body.data.mode === 'selected'
    ? { mode: 'selected', ids: body.data.ids, acknowledgedDuplicates: body.data.acknowledged_duplicates, registryAnswers: body.data.registry_answers && new Map(body.data.registry_answers.map((a) => [a.proposal_id, a.registry])), thirdParties: body.data.third_parties && new Map(body.data.third_parties.map((x) => [x.proposal_id, x.nickname])), categories: body.data.categories && new Map(body.data.categories.map((x) => [x.proposal_id, x.category])) }
    : body.data;
  const r = await decideBatch(dep.decision, claims, req.batchId, decision);
  if (r.type === 'new_duplicates') return { status: 409, body: { error: { field: 'duplicates', message: NEW_DUPLICATES }, items: r.items } };
  if (r.type === 'registry_questions') return { status: 409, body: { error: { field: 'registry', message: REGISTRY_QUESTIONS }, items: r.items } };
  return r.type === 'not_found' ? NOT_FOUND : { status: 200, body: r };
}

/** POST /api/batches/:id/payment-method: the lines read without a payment method go to this account or card. */
export async function handlePaymentMethodAssignment(
  dep: DocumentsHandlerDependencies,
  req: { batchId: string; body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  if (!UUID.test(req.batchId)) return NOT_FOUND;
  const body = bodyPaymentMethod.safeParse(req.body);
  if (!body.success) return { status: 422, body: { error: { field: 'payment_method_id', message: 'Escolha a conta ou o cartão do documento.' } } };
  const r = await assignPaymentMethod(dep.statement, claims, req.batchId, body.data.payment_method_id);
  return r.type === 'not_found' ? NOT_FOUND : { status: 200, body: r };
}

/** POST /api/batches/:id/paid: the statement of this batch was already paid, or will be on `pay_on`. */
export async function handleStatementPaid(
  dep: DocumentsHandlerDependencies,
  req: { batchId: string; body: unknown; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  if (!UUID.test(req.batchId)) return NOT_FOUND;
  const invalidDate: ResponseHttp = { status: 422, body: { error: { field: 'pay_on', message: 'Escolha um dia depois de hoje.' } } };
  const body = bodyPaid.safeParse(req.body ?? {});
  if (!body.success) return invalidDate;
  const r = await payStatement(dep.statement, claims, req.batchId, 'on_due_date' in body.data ? 'due_date' : ((body.data.pay_on ?? null) as CivilDate | null));
  if (r.type === 'invalid_date') return invalidDate;
  return r.type === 'not_found' ? NOT_FOUND : { status: 200, body: r };
}

/** GET /api/batches/payments?ids=…: which statements just read the projection still takes from the balance. */
export async function handleStatementsToConfirm(
  dep: DocumentsHandlerDependencies,
  req: { ids: readonly string[]; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  const ids = batchIds.safeParse(req.ids);
  if (!ids.success) return { status: 422, body: { error: { field: 'ids', message: 'Não encontrei essas faturas.' } } };
  return { status: 200, body: { statements: await statementsToConfirm(dep.statement, claims, ids.data) } };
}

/** POST /api/batches/:id/reopen: undoes the discard of the whole batch. */
export async function handleBatchReopening(
  dep: DocumentsHandlerDependencies,
  req: { batchId: string; credentials: RequestCredentials },
): Promise<ResponseHttp> {
  const claims = await getRequestUser(req.credentials, dep.verifier);
  if (claims === null) return WITHOUT_SESSION;
  if (!UUID.test(req.batchId)) return NOT_FOUND;
  const r = await reopenBatch(dep.reopening, claims, req.batchId);
  return r.type === 'not_found' ? NOT_FOUND : { status: 200, body: r };
}
