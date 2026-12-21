import { ErrorAi } from '../../ports/client-ai';
import type { ClientAi } from '../../ports/client-ai';
import type { UserStorage } from '../../ports/storage';
import type { ClaimsUser, ExecutorTransactional, Tx } from '../../ports/executor-transactional';
import type { RepositoryDocuments } from '../../ports/repository-documents';
import type { RepositoryBatches } from '../../ports/repository-batches';
import { extractDocument } from '../../ai/extraction/extract-document';
import type { UsageAccumulated } from '../../ai/extraction/extract-document';
import { reconcileBatch, linesForInputs } from '../../ai/extraction/lines-for-proposals';
import type { Reconciliation } from '../../ai/extraction/lines-for-proposals';
import type { Extraction } from '../../ai/extraction/schema-extraction';
import { TEMPLATES } from '../../ai/templates';
import type { TemplateKey } from '../../ai/templates';
import { fixUsage, reserveUsage } from '../ai/usage-control';
import type { UsageDependencies } from '../ai/usage-control';
import { createProposal } from '../proposals/create-proposal';
import type { ProposalDependencies, OutputProposal } from '../proposals/create-proposal';

/** Monthly limit reservation for one document (Sonnet): covers a multi-page invoice and the re-reading by ranges. */
export const DOCUMENT_MICROUSD_COST_MAX = 150_000;

export interface ProcessingDependencies {
  executor: ExecutorTransactional;
  documents: RepositoryDocuments;
  batches: RepositoryBatches;
  storage: Pick<UserStorage, 'download'>;
  ai: ClientAi;
  usage: UsageDependencies;
  proposals: ProposalDependencies;
  ids: () => string;
}

export interface BatchItem {
  proposalId: string;
  status: OutputProposal['status'];
  summary: string;
  effects: string[];
  missing: { field: string; question: string }[];
  suspiciousDuplicate: string[];
  /** Duplicates and incomplete lines start unchecked. */
  markedByDefault: boolean;
}

export type ProcessingResult =
  | { type: 'batch'; batchId: string; documentType: Extraction['type_document']; reconciliation: Reconciliation; notices: string[]; items: BatchItem[] }
  | { type: 'failure'; reason: TemplateKey; text: string }
  | { type: 'not_found' };

const failure = (reason: TemplateKey): ProcessingResult => ({ type: 'failure', reason, text: TEMPLATES[reason] });
const Source = { 'application/pdf': 'pdf' } as const;

/**
 * Document → batch of pending proposals. The AI only extracts text (no tools, document marked as data); each line goes
 * through `createProposal` (core) and NOTHING affects the Map until review. No transaction stays open during the AI call.
 */
export async function processDocument(
  dep: ProcessingDependencies,
  claims: ClaimsUser,
  token: string,
  input: { documentId: string; methodId: string | null },
): Promise<ProcessingResult> {
  const run = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> => dep.executor.withUserTransaction(claims, fn, { write: true });

  const start = await run(async (tx) => {
    const document = await dep.documents.get(tx, input.documentId);
    if (!document) return { type: 'not_found' as const };
    const reserve = await reserveUsage(dep.usage, tx, DOCUMENT_MICROUSD_COST_MAX);
    return reserve.ok ? { type: 'ok' as const, document } : { type: 'refusal' as const, reason: reserve.reason };
  });
  if (start.type === 'not_found') return { type: 'not_found' };
  if (start.type === 'refusal') return failure(start.reason);

  const usage: UsageAccumulated = { costMicroUsd: 0, input: 0, output: 0, cacheWrite: 0, cacheReading: 0, model: 'none' };
  const fix = (tx: Tx): Promise<void> =>
    fixUsage(dep.usage, tx, DOCUMENT_MICROUSD_COST_MAX, usage.costMicroUsd, {
      route: 'document', model: usage.model, tokensInput: usage.input, tokensOutput: usage.output,
      tokensCacheWrite: usage.cacheWrite, tokensCacheReading: usage.cacheReading,
    });

  let extraction: Extraction;
  try {
    const bytes = await dep.storage.download(token, start.document.path);
    extraction = await extractDocument(dep.ai, { bytes, mime: start.document.mime }, usage);
  } catch (error) {
    await run(fix);
    return failure(error instanceof ErrorAi ? (error.code === 'refusal' ? 'refusal' : error.code === 'time_exhausted' ? 'time_exhausted' : 'ai_unavailable') : 'ai_unavailable');
  }

  const source = start.document.mime in Source ? 'pdf' : 'photo';
  const batchId = dep.ids();
  const items = await run(async (tx) => {
    await dep.batches.create(tx, { id: batchId, documentId: input.documentId, source });
    const created: BatchItem[] = [];
    for (const l of linesForInputs(extraction, input.methodId)) {
      const p = await createProposal(dep.proposals, tx, l.input, source, { batchId, documentInstallment: l.documentInstallment });
      created.push({
        proposalId: p.proposal_id, status: p.status, summary: p.summary, effects: p.effects, missing: p.missing,
        suspiciousDuplicate: p.suspicious_duplicate, markedByDefault: p.status === 'pending' && p.suspicious_duplicate.length === 0,
      });
    }
    await dep.documents.markProcessed(tx, input.documentId);
    await fix(tx);
    return created;
  }).catch(async (error: unknown) => {
    await run(fix); // the batch's transaction undid everything, including the settlement: releases the reservation
    throw error;
  });

  return { type: 'batch', batchId, documentType: extraction.type_document, reconciliation: reconcileBatch(extraction), notices: extraction.notices, items };
}
