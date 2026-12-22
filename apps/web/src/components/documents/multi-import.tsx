'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { pdfNeedsPassword } from '../../client/pdf/unlock';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';
import { LABEL } from '../styles';
import { BatchReview } from './batch-review';
import type { BatchForReview } from './batch-review';

const MAX_FILES = 6;

interface Props {
  /** Documents the plan still allows this month. */
  slots: number;
  paymentMethodId: string | null;
  send?: typeof fetch;
  needsPassword?: (bytes: Uint8Array) => Promise<boolean>;
}

type Reading = { type: 'reading' } | { type: 'batch'; batch: BatchForReview } | { type: 'failure'; text: string };
type ProcessReply = BatchForReview & { type: string; text: string };

function refusalOf(count: number, slots: number): string | null {
  if (count > MAX_FILES) return `Escolha até ${MAX_FILES} arquivos.`;
  if (count > slots) return `Seu plano tem ${slots} documentos disponíveis neste mês. Escolha até essa quantidade.`;
  return null;
}

/** Several statements at once. Each one is reviewed before the next is read, so repeated installments are noticed. */
export function MultiImport({ slots, paymentMethodId, send = (...a) => fetch(...a), needsPassword = (b) => pdfNeedsPassword(b) }: Props) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [index, setIndex] = useState(0);
  const [reading, setReading] = useState<Reading | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);

  async function readFile(file: File): Promise<Reading> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const isPdf = file.type === 'application/pdf';
    if (isPdf && (await needsPassword(bytes.slice()))) return { type: 'failure', text: 'Esse PDF tem senha. Envie ele sozinho, pelo campo de cima.' };
    const body = new FormData();
    body.append('file', file);
    const sent = await requestJson<{ document_id: string; message: string }>(send, '/api/documents', { method: 'POST', body });
    if (sent.status !== 201 || !sent.body.document_id) {
      return { type: 'failure', text: sent.body.error?.message ?? sent.body.message ?? 'Não deu para enviar agora.' };
    }
    const r = await requestJson<ProcessReply>(send, `/api/documents/${sent.body.document_id}/process`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payment_method_id: paymentMethodId }),
    });
    if (r.body.type === 'batch') return { type: 'batch', batch: r.body as BatchForReview };
    return { type: 'failure', text: r.body.error?.message ?? r.body.text ?? 'Não consegui ler esse arquivo.' };
  }

  async function open(list: File[], position: number) {
    const file = list[position];
    if (!file) return;
    setIndex(position);
    setReading({ type: 'reading' });
    setReading(await readFile(file));
  }

  function choose(list: File[]) {
    const problem = refusalOf(list.length, slots);
    setRefusal(problem);
    if (problem) return;
    setFiles(list);
    void open(list, 0);
  }

  const busy = reading?.type === 'reading';
  return (
    <section aria-label="Vários meses" className="flex flex-col gap-3">
      <label htmlFor="files" className={LABEL}>Até 6 arquivos de uma vez</label>
      <input id="files" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy}
        onChange={(e) => choose([...(e.target.files ?? [])])}
        className="block w-full text-[15px] text-plum file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-accent file:px-4 file:font-bold file:text-plum"
      />
      {refusal !== null && <p role="alert" className="m-0">{refusal}</p>}
      {reading !== null && <p className="m-0 font-bold">Arquivo {index + 1} de {files.length}: {files[index]?.name}</p>}
      {busy && <p role="status" className="m-0 text-muted">Lendo o documento…</p>}
      {reading?.type === 'failure' && <p role="alert" className="m-0">{reading.text}</p>}
      {reading?.type === 'batch' && <BatchReview key={reading.batch.batchId + index} batch={reading.batch} send={send} onDecide={() => router.refresh()} />}
      {reading !== null && !busy && index + 1 < files.length && (
        <Button type="button" className="h-12" onClick={() => void open(files, index + 1)}>Ler o próximo arquivo</Button>
      )}
    </section>
  );
}
