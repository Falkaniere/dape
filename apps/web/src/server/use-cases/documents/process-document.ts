import { addMonths, referenceMonthOf } from '@dape/core';
import type { CivilDate, ReferenceMonth } from '@dape/core';
import { AiError } from '../../ports/ai-client';
import type { AiClient } from '../../ports/ai-client';
import type { UserStorage } from '../../ports/storage';
import type { UserClaims, DbTransactionExecutor, Tx } from '../../ports/db-transaction-executor';
import type { DocumentsRepository, StoredDocument } from '../../ports/documents-repository';
import type { BatchesRepository } from '../../ports/batches-repository';
import { MAX_SPREADSHEET_LINES, readSpreadsheet } from '../../spreadsheet/spreadsheet-extraction';
import type { SpreadsheetError } from '../../spreadsheet/spreadsheet-extraction';
import { extractDocument } from '../../ai/extraction/extract-document';
import type { AccumulatedUsage } from '../../ai/extraction/extract-document';
import { documentTotals, linesToInputs, statementMonthOf, cardSuggestionOf, leftOutWarnings } from '../../ai/extraction/lines-for-proposals';
import type { CardSuggestion } from '../../ai/extraction/lines-for-proposals';
import type { Extraction } from '../../ai/extraction/extraction-schema';
import { TEMPLATES } from '../../ai/templates';
import type { KeyTemplate } from '../../ai/templates';
import { settleUsage, reserveUsage } from '../ai/usage-control';
import type { UsageDependencies } from '../ai/usage-control';
import { createProposal } from '../proposals/create-proposal';
import type { ProposalDependencies } from '../proposals/create-proposal';
import { methodOf } from './assign-payment-method';
import { readBatchView } from './batch-view';
import type { BatchView } from './batch-view';
import { sourceOf } from './file-types';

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

export type ProcessingResult =
  | ({ type: 'batch'; card: CardSuggestion | null } & BatchView)
  | { type: 'failure'; reason: KeyTemplate | SpreadsheetError | 'choose_method'; text: string }
  /** A card spreadsheet does not say which statement it is. `months`: the ones it can be. */
  | { type: 'failure'; reason: 'choose_month'; text: string; months: ReferenceMonth[] }
  | { type: 'not_found' };

const failure = (reason: KeyTemplate): ProcessingResult => ({ type: 'failure', reason, text: TEMPLATES[reason] });
const refuseSpreadsheet = (reason: keyof typeof SPREADSHEET_FAILURES): ProcessingResult => ({ type: 'failure', reason, text: SPREADSHEET_FAILURES[reason] });

const SPREADSHEET_FAILURES: Readonly<Record<SpreadsheetError | 'choose_method', string>> = {
  choose_method: 'Para ler uma planilha, preciso saber de qual conta ou cartão ela é. Envie pela Conversa, escolhendo a conta ou o cartão antes.',
  columns: 'Não achei as colunas de data, descrição e valor nessa planilha. Confira se a primeira linha tem esses nomes, ou envie o PDF.',
  direction: 'Nessa planilha não dá para saber o que entrou e o que saiu: todos os valores estão sem sinal. Envie o PDF do extrato.',
  empty: 'Não achei nenhum lançamento nessa planilha.',
  too_many: `Essa planilha tem mais de ${MAX_SPREADSHEET_LINES} lançamentos. Divida por mês e envie uma de cada vez.`,
  unreadable: 'Não consegui abrir essa planilha. Salve de novo como .xlsx ou CSV, ou envie o PDF.',
};

const CHOOSE_MONTH = 'Para ler a planilha de um cartão, preciso saber em que mês a fatura vence.';
/** From next month's statement back to a year ago. */
const MONTHS_TO_CHOOSE = 13;

function chooseMonth(today: CivilDate): ProcessingResult {
  const next = addMonths(referenceMonthOf(today), 1);
  return { type: 'failure', reason: 'choose_month', text: CHOOSE_MONTH, months: Array.from({ length: MONTHS_TO_CHOOSE }, (_, i) => addMonths(next, -i)) };
}

/**
 * A spreadsheet is read by code: no AI, no cost.
 * Document → batch of pending proposals. The AI only extracts text (no tools, document marked as data); each line goes
 * through `createProposal` (core) and NOTHING affects the projection until the review. No transaction stays open during the AI call.
 */
export async function processDocument(
  dep: ProcessingDependencies,
  claims: UserClaims,
  token: string,
  input: { documentId: string; paymentMethodId: string | null; statementMonth?: ReferenceMonth | null },
): Promise<ProcessingResult> {
  const run = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> => dep.executor.withUserDbTransaction(claims, fn, { write: true });

  const start = await run(async (tx) => {
    const document = await dep.documents.get(tx, input.documentId);
    if (!document) return { type: 'not_found' as const };
    if (sourceOf(document.mime) === 'spreadsheet') {
      const { snapshot } = await dep.proposals.snapshot.load(tx);
      const method = input.paymentMethodId === null ? null : methodOf(snapshot, input.paymentMethodId);
      return { type: 'spreadsheet' as const, document, method };
    }
    const reserve = await reserveUsage(dep.usage, tx, DOCUMENT_MAX_COST_MICROUSD);
    return reserve.ok ? { type: 'ok' as const, document } : { type: 'refusal' as const, reason: reserve.reason };
  });
  if (start.type === 'not_found') return { type: 'not_found' };
  if (start.type === 'refusal') return failure(start.reason);
  if (start.type === 'spreadsheet') {
    if (start.method === null) return refuseSpreadsheet('choose_method');
    const statementMonth = start.method.type === 'card' ? (input.statementMonth ?? null) : null;
    if (start.method.type === 'card' && statementMonth === null) return chooseMonth(dep.proposals.clock.today());
    const read = readSpreadsheet(await dep.storage.download(token, start.document.path), start.method.type);
    return read.ok ? run((tx) => storeBatch(dep, tx, read.value, start.document, input.paymentMethodId, statementMonth)) : refuseSpreadsheet(read.error);
  }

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

  return run(async (tx) => {
    const result = await storeBatch(dep, tx, extraction, start.document, input.paymentMethodId);
    await settle(tx);
    return result;
  }).catch(async (error: unknown) => {
    await run(settle); // the batch transaction undid everything, including the settlement: release the reservation
    throw error;
  });
}

/** Every line becomes a pending proposal. None of them changes the snapshot, so it is read once for the whole document. */
async function storeBatch(
  dep: ProcessingDependencies, tx: Tx, extraction: Extraction, document: StoredDocument, paymentMethodId: string | null,
  chosenMonth: ReferenceMonth | null = null,
): Promise<ProcessingResult> {
  const batchId = dep.ids();
  const today = dep.proposals.clock.today();
  const source = sourceOf(document.mime);
  const warnings = [...extraction.warnings, ...leftOutWarnings(extraction)];
  await dep.batches.create(tx, { id: batchId, documentId: document.id, source, warnings, ...documentTotals(extraction) });
  const loaded = await dep.proposals.snapshot.load(tx);
  const proposals: ProposalDependencies = { ...dep.proposals, snapshot: { load: async () => loaded } };
  const statementMonth = chosenMonth ?? statementMonthOf(extraction, today);
  const taken = new Set<string>();
  for (const l of linesToInputs(extraction, paymentMethodId)) {
    await createProposal(proposals, tx, l.input, source, { batchId, documentInstallment: l.documentInstallment, statementMonth, taken });
  }
  await dep.documents.markProcessed(tx, document.id);
  const view = await readBatchView({ batches: dep.batches, snapshot: proposals.snapshot }, tx, batchId);
  if (view === null) throw new Error('The batch just stored was not found');
  return { type: 'batch', card: cardSuggestionOf(extraction, today), ...view };
}
