'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormEntry } from '../accounts/form-entry';
import type { MethodOption } from '../accounts/form-entry';
import { Button } from '../button';
import { Field, Label } from '../styles';
import { ReviewBatch } from './review-batch';
import type { BatchForReview } from './review-batch';
import { SelectorFile } from './selector-file';

type Response = ({ type: 'batch' } & BatchForReview) | { type: 'failure'; text: string } | { type: 'not_found' } | { error: { message: string } };

/** Photo or PDF → upload → AI reading → batch review. AI failure opens the manual form. */
export function DocumentUpload({ methods, send = (...a) => fetch(...a) }: { methods: MethodOption[]; send?: typeof fetch }) {
  const router = useRouter();
  const [methodId, setMethodId] = useState('');
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [batch, setBatch] = useState<BatchForReview | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  async function parse(id: string) {
    setReading(true);
    setFailure(null);
    const r = await send(`/api/documents/${id}/process`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ method_id: methodId === '' ? null : methodId }) });
    const json = (await r.json()) as Response;
    setReading(false);
    if ('error' in json) setFailure(json.error.message);
    else if (json.type === 'batch') setBatch(json);
    else if (json.type === 'failure') setFailure(json.text);
    else setFailure('Não encontrei esse arquivo.');
  }

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor="document-method" className={Label}>De qual conta ou cartão é o documento?</label>
      <select id="document-method" className={Field} value={methodId} onChange={(e) => setMethodId(e.target.value)}>
        <option value="">Não sei (eu pergunto depois)</option>
        {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <SelectorFile send={send} toSend={(id) => setDocumentId(id)} />
      {documentId !== null && batch === null && !reading && <Button type="button" className="h-12" onClick={() => void parse(documentId)}>Ler o documento</Button>}
      {reading && <p role="status" className="text-text-2">Lendo o documento…</p>}
      {failure !== null && (
        <section aria-label="Lançar manualmente" className="flex flex-col gap-2 rounded-2xl bg-white p-4">
          <p role="alert">{failure}</p>
          <FormEntry methods={methods} toChange={() => router.refresh()} />
        </section>
      )}
      {batch !== null && <ReviewBatch batch={batch} toDecide={() => router.refresh()} />}
    </div>
  );
}
