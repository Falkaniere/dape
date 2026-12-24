'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { requestJson } from '../../client/request-json';
import { TransactionForm } from '../accounts/transaction-form';
import type { PaymentMethodOption } from '../accounts/transaction-form';
import { Button } from '../button';
import { FIELD, LABEL } from '../styles';
import { BatchReview } from './batch-review';
import type { BatchForReview, ItemReview } from './batch-review';
import { useReportDocumentBusy } from './document-busy';
import { FileSelector } from './file-selector';
import { PaymentMethodStep } from './payment-method-step';

type Response = ({ type: 'batch' } & BatchForReview) | { type: 'failure'; text: string } | { type: 'not_found' } | { error: { message: string } };

const SENT_BEFORE = 'Você já enviou este arquivo. Estes são os lançamentos que eu li.';
const needsPaymentMethod = (items: ItemReview[]): boolean => items.some((i) => i.missing.some((m) => m.field === 'paymentMethod'));

/** Photo or PDF → upload → AI reading → payment method, if it is missing → batch review. AI failure opens the manual form. */
export function DocumentSubmission({ paymentMethods, send = (...a) => fetch(...a) }: { paymentMethods: PaymentMethodOption[]; send?: typeof fetch }) {
  const router = useRouter();
  const [paymentMethodId, setPaymentMethodId] = useState('');
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [reading, setReading] = useState(false);
  const [batch, setBatch] = useState<BatchForReview | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [askMethod, setAskMethod] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  useReportDocumentBusy(uploading || reading);

  function startOver(nextDocumentId: string | null) {
    setDocumentId(nextDocumentId);
    setBatch(null);
    setFailure(null);
  }

  function review(next: BatchForReview) {
    setAskMethod(needsPaymentMethod(next.items));
    setBatch(next);
  }

  async function read(id: string) {
    setReading(true);
    setFailure(null);
    const r = await requestJson(send, `/api/documents/${id}/process`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payment_method_id: paymentMethodId === '' ? null : paymentMethodId }) });
    const json = r.body as Response;
    setReading(false);
    if ('error' in json) setFailure(json.error.message);
    else if (json.type === 'batch') review(json);
    else if (json.type === 'failure') setFailure(json.text);
    else setFailure('Não encontrei esse arquivo.');
  }

  async function reopen(batchId: string) {
    startOver(null);
    setReading(true);
    const r = await requestJson<{ items: ItemReview[] }>(send, `/api/batches/${batchId}/reopen`, { method: 'POST' });
    setReading(false);
    if (r.ok && r.body.items) review({ batchId, items: r.body.items, warnings: [SENT_BEFORE] });
    else setFailure(r.body.error?.message ?? 'Não deu para abrir os lançamentos agora.');
  }

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor="document-payment-method" className={LABEL}>De qual conta ou cartão é o documento?</label>
      <select id="document-payment-method" className={FIELD} value={paymentMethodId} onChange={(e) => setPaymentMethodId(e.target.value)}>
        <option value="">Não sei (eu pergunto depois)</option>
        {paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <FileSelector send={send} onSend={startOver} onDuplicate={(id) => void reopen(id)} onBusyChange={setUploading} disabled={reading || assigning} />
      {documentId !== null && batch === null && !reading && <Button type="button" className="h-12" onClick={() => void read(documentId)}>Ler o documento</Button>}
      {reading && <p role="status" className="text-muted">Lendo o documento…</p>}
      {failure !== null && (
        <section aria-label="Lançar manualmente" className="flex flex-col gap-2 rounded-2xl bg-white p-4">
          <p role="alert">{failure}</p>
          <TransactionForm paymentMethods={paymentMethods} onChange={() => router.refresh()} />
        </section>
      )}
      {batch !== null && askMethod && (
        <PaymentMethodStep
          batchId={batch.batchId} paymentMethods={paymentMethods} send={send} onBusyChange={setAssigning}
          onAssign={(items) => {
            setBatch({ ...batch, items });
            setAskMethod(false);
          }}
        />
      )}
      {batch !== null && !askMethod && <BatchReview key={batch.batchId} batch={batch} send={send} onDecide={() => router.refresh()} />}
    </div>
  );
}
