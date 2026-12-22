import { AiError } from '../../ports/ai-client';
import type { AiClient } from '../../ports/ai-client';
import type { UserStorage } from '../../ports/storage';
import type { UserClaims, DbTransactionExecutor, Tx } from '../../ports/db-transaction-executor';
import type { DocumentsRepository } from '../../ports/documents-repository';
import type { BatchesRepository } from '../../ports/batches-repository';
import { extractDocument } from '../../ai/extraction/extract-document';
import type { AccumulatedUsage } from '../../ai/extraction/extract-document';
import { reconcileBatch, linesToInputs, statementMonthOf, cardSuggestionOf, leftOutWarnings } from '../../ai/extraction/lines-for-proposals';
import type { CardSuggestion, Reconciliation } from '../../ai/extraction/lines-for-proposals';
import type { Extraction } from '../../ai/extraction/extraction-schema';
import { TEMPLATES } from '../../ai/templates';
import type { KeyTemplate } from '../../ai/templates';
import { settleUsage, reserveUsage } from '../ai/usage-control';
import { accessRefusal, documentLimitText } from '../billing/messages';
import type { UsageDependencies } from '../ai/usage-control';
import { createProposal } from '../proposals/create-proposal';
import type { ProposalDependencies, ProposalOutput } from '../proposals/create-proposal';

/** Monthly-limit reservation for one document (Sonnet): covers a multi-page statement and re-reading by ranges. */
export const DOCUMENT_MAX_COST_MICROUSD = 150_000;

export interface ProcessingDependencies {
  executor: DbTransactionExecutor;
  documents: DocumentsRepository;
  batches: BatchesRepository;
  storage: Pick<UserStorage, 'download'>;
  ai: AiClient;
  usage: UsageDependencies;
  proposals: ProposalDependencies;
  ids: () => string;
}

export interface ItemBatch {
  proposalId: string;
  status: ProposalOutput['status'];
  summary: string;
  effects: string[];
  missing: { field: string; question: string }[];
  duplicateSuspicions: string[];
  /** Duplicates and incomplete lines start unchecked. */
  checkedByDefault: boolean;
}

export type ProcessingResult =
  | { type: 'batch'; batchId: string; typeDocument: Extraction['document_type']; reconciliation: Reconciliation; warnings: string[]; items: ItemBatch[]; card: CardSuggestion | null }
  | { type: 'failure'; reason: KeyTemplate | 'document_limit'; text: string }
  | { type: 'not_found' };

const failure = (reason: KeyTemplate): ProcessingResult => ({ type: 'failure', reason, text: TEMPLATES[reason] });
const SOURCE = { 'application/pdf': 'pdf' } as const;

/**
 * Takes the plan's document slot and then the AI cost, in the caller's transaction. Returns the refusal, or `null`
 * when the reading may start. A document already read is never read again, with billing on or off.
 */
async function reserveReading(dep: ProcessingDependencies, tx: Tx, documentId: string, status: string): Promise<ProcessingResult | null> {
  if (status === 'processed') return failure('already_read');
  const billing = dep.usage.billing;
  if (billing) {
    const slot = await billing.reserveDocument(tx, documentId);
    if (slot === 'already_read') return failure('already_read');
    if (slot === 'read_only') return failure(accessRefusal(await billing.current(tx)));
    if (slot === 'limit_reached') return { type: 'failure', reason: 'document_limit', text: documentLimitText(await billing.current(tx)) };
  }
  const reserve = await reserveUsage(dep.usage, tx, DOCUMENT_MAX_COST_MICROUSD);
  if (reserve.ok) return null;
  await billing?.releaseDocument(tx, documentId);
  return failure(reserve.reason);
}

/**
 * Document → batch of pending proposals. The AI only extracts text (no tools, document marked as data); each line goes
 * through `createProposal` (core) and NOTHING affects the Map until the review. No transaction stays open during the AI call.
 */
export async function processDocument(
  dep: ProcessingDependencies,
  claims: UserClaims,
  token: string,
  input: { documentId: string; paymentMethodId: string | null },
): Promise<ProcessingResult> {
  const run = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> => dep.executor.withUserDbTransaction(claims, fn, { write: true });

  const start = await run(async (tx) => {
    const document = await dep.documents.get(tx, input.documentId);
    if (!document) return { type: 'not_found' as const };
    const refusal = await reserveReading(dep, tx, input.documentId, document.status);
    return refusal ? { type: 'refused' as const, refusal } : { type: 'ok' as const, document };
  });
  if (start.type === 'not_found') return { type: 'not_found' };
  if (start.type === 'refused') return start.refusal;

  const usage: AccumulatedUsage = { costMicroUsd: 0, input: 0, output: 0, cacheWrite: 0, cacheReading: 0, model: 'none' };
  const settle = (tx: Tx): Promise<void> =>
    settleUsage(dep.usage, tx, DOCUMENT_MAX_COST_MICROUSD, usage.costMicroUsd, {
      route: 'document', model: usage.model, tokensInput: usage.input, tokensOutput: usage.output,
      tokensCacheWrite: usage.cacheWrite, tokensCacheRead: usage.cacheReading,
    });

  const giveUp = async (tx: Tx): Promise<void> => {
    await dep.usage.billing?.releaseDocument(tx, input.documentId);
    await settle(tx);
  };

  let extraction: Extraction;
  try {
    const bytes = await dep.storage.download(token, start.document.path);
    extraction = await extractDocument(dep.ai, { bytes, mime: start.document.mime }, usage);
  } catch (error) {
    await run(giveUp);
    return failure(error instanceof AiError ? (error.code === 'refusal' ? 'refusal' : error.code === 'timeout' ? 'timeout' : 'ai_unavailable') : 'ai_unavailable');
  }

  const source = start.document.mime in SOURCE ? 'pdf' : 'photo';
  const batchId = dep.ids();
  const items = await run(async (tx) => {
    await dep.batches.create(tx, { id: batchId, documentId: input.documentId, source });
    const created: ItemBatch[] = [];
    const statementMonth = statementMonthOf(extraction, dep.proposals.clock.today());
    for (const l of linesToInputs(extraction, input.paymentMethodId)) {
      const p = await createProposal(dep.proposals, tx, l.input, source, { batchId, documentInstallment: l.documentInstallment, statementMonth });
      created.push({
        proposalId: p.proposal_id, status: p.status, summary: p.summary, effects: p.effects, missing: p.missing,
        duplicateSuspicions: p.duplicate_suspicions, checkedByDefault: p.status === 'pending' && p.duplicate_suspicions.length === 0,
      });
    }
    await dep.documents.markProcessed(tx, input.documentId);
    await dep.usage.billing?.consumeDocument(tx, input.documentId);
    await settle(tx);
    return created;
  }).catch(async (error: unknown) => {
    await run(giveUp); // the batch transaction undid everything, including the settlement: release the reservations
    throw error;
  });

  return { type: 'batch', batchId, typeDocument: extraction.document_type, reconciliation: reconcileBatch(extraction), warnings: [...extraction.warnings, ...leftOutWarnings(extraction)], items, card: cardSuggestionOf(extraction, dep.proposals.clock.today()) };
}
