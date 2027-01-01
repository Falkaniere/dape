import type { ReferenceMonth } from '@dape/core';
import type { BatchView } from '@/server/use-cases/documents/batch-view';
import { requestJson } from '../request-json';

/** What a card statement says about its card; absent when the file had been read before. */
export interface CardOnStatement {
  name: string;
  closingDay: number | null;
  dueDay: number | null;
}
export type Statement = BatchView & { statementMonth: ReferenceMonth; card?: CardOnStatement | null };

export type StatementRead =
  | { type: 'read'; statement: Statement }
  /** Sent and reviewed before: nothing left to review, but it still counts. */
  | { type: 'recorded'; batchId: string }
  | { type: 'left_out'; reason: string };

export interface ReadStatementOptions {
  send: typeof fetch;
  needsPassword: (bytes: Uint8Array) => Promise<boolean>;
  /** The PDF without its password, unlocked on the device; null when the user gives up on this file. */
  unlock: (file: { name: string; bytes: Uint8Array }) => Promise<Uint8Array | null>;
}

const NOT_A_STATEMENT = 'não parece uma fatura de cartão.';
const NO_MONTH = 'não parece uma fatura de cartão, ou não consegui ler quando ela vence.';
const FAILED = 'não deu para ler agora.';
const isPdf = (b: Uint8Array): boolean => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;
const leftOut = (reason: string): StatementRead => ({ type: 'left_out', reason });

type Sent = { document_id: string; duplicate: boolean; batch_id: string | null; recorded_batch_id: string | null; message: string };
type Processed = { type: 'batch' | 'failure'; text: string; card: CardOnStatement | null } & BatchView;

function asStatement(view: Partial<BatchView>, card?: CardOnStatement | null): StatementRead {
  if (!view.statementMonth) return leftOut(card === undefined ? NO_MONTH : 'não consegui ler quando ela vence.');
  return { type: 'read', statement: { ...(view as BatchView), statementMonth: view.statementMonth, ...(card !== undefined && { card }) } };
}

async function openAgain(send: typeof fetch, batchId: string): Promise<StatementRead> {
  const r = await requestJson<BatchView>(send, `/api/batches/${batchId}/reopen`, { method: 'POST' });
  if (!r.ok || !r.body.items) return leftOut(r.body.error?.message ?? FAILED);
  return asStatement(r.body);
}

/** One file → sent → read. The card is not said yet: it is only known, and repeated purchases only found, when each review opens. */
export async function readStatement(file: File, { send, needsPassword, unlock }: ReadStatementOptions): Promise<StatementRead> {
  let bytes: Uint8Array | null = new Uint8Array(await file.arrayBuffer());
  if (isPdf(bytes) && (await needsPassword(bytes))) bytes = await unlock({ name: file.name, bytes });
  if (bytes === null) return leftOut('ficou de fora porque tem senha.');

  const body = new FormData();
  body.append('file', new File([bytes as BlobPart], file.name));
  const sent = await requestJson<Sent>(send, '/api/documents', { method: 'POST', body });
  if (!sent.ok) return leftOut(sent.body.error?.message ?? 'não deu para enviar agora.');
  if (sent.body.duplicate && sent.body.batch_id) return openAgain(send, sent.body.batch_id);
  if (sent.body.duplicate && sent.body.recorded_batch_id) return { type: 'recorded', batchId: sent.body.recorded_batch_id };
  if (sent.body.duplicate || !sent.body.document_id) return leftOut(sent.body.message ?? FAILED);

  const read = await requestJson<Processed>(send, `/api/documents/${sent.body.document_id}/process`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payment_method_id: null }) });
  if (!read.ok) return leftOut(read.body.error?.message ?? FAILED);
  if (read.body.type !== 'batch') return leftOut(read.body.text ?? FAILED);
  if (!read.body.card) return leftOut(NOT_A_STATEMENT);
  if (read.body.items?.length === 0) return leftOut('não achei compras nela.');
  return asStatement(read.body, read.body.card);
}
