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
  | { type: 'failure'; reason: KeyTemplate; text: string }
  | { type: 'not_found' };

const failure = (reason: KeyTemplate): ProcessingResult => ({ type: 'failure', reason, text: TEMPLATES[reason] });
const SOURCE = { 'application/pdf': 'pdf' } as const;

/**
 * Document → batch of pending proposals. The AI only extracts text (no tools, document marked as data); each line goes
 * through `createProposal` (core) and NOTHING affects the projection until the review. No transaction stays open during the AI call.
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
    const reserve = await reserveUsage(dep.usage, tx, DOCUMENT_MAX_COST_MICROUSD);
    return reserve.ok ? { type: 'ok' as const, document } : { type: 'refusal' as const, reason: reserve.reason };
  });
  if (start.type === 'not_found') return { type: 'not_found' };
  if (start.type === 'refusal') return failure(start.reason);

  const usage: AccumulatedUsage = { costMicroUsd: 0, input: 0, output: 0, cacheWrite: 0, cacheReading: 0, model: 'none' };
  const settle = (tx: Tx): Promise<void> =>
    settleUsage(dep.usage, tx, DOCUMENT_MAX_COST_MICROUSD, usage.costMicroUsd, {
      route: 'document', model: usage.model, tokensInput: usage.input, tokensOutput: usage.output,
      tokensCacheWrite: usage.cacheWrite, tokensCacheRead: usage.cacheReading,
    });

  let extraction: Extraction;
  try {
    const bytes = await dep.storage.download(token, start.document.path);
    extraction = await extractDocument(dep.ai, { bytes, mime: start.document.mime }, usage);
  } catch (error) {
    await run(settle);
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
    await settle(tx);
    return created;
  }).catch(async (error: unknown) => {
    await run(settle); // the batch transaction undid everything, including the settlement: release the reservation
    throw error;
  });

  return { type: 'batch', batchId, typeDocument: extraction.document_type, reconciliation: reconcileBatch(extraction), warnings: [...extraction.warnings, ...leftOutWarnings(extraction)], items, card: cardSuggestionOf(extraction, dep.proposals.clock.today()) };
}
