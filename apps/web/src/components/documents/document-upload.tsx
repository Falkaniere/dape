'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { requestJson } from '../../client/request-json';
import { TransactionForm } from '../accounts/transaction-form';
import type { PaymentMethodOption } from '../accounts/transaction-form';
import { Button } from '../button';
import { FIELD, LABEL } from '../styles';
import { BatchReview } from './batch-review';
import type { BatchForReview } from './batch-review';
import { FileSelector } from './file-selector';
import { MultiImport } from './multi-import';

type Response = ({ type: 'batch' } & BatchForReview) | { type: 'failure'; text: string } | { type: 'not_found' } | { error: { message: string } };

/** Photo or PDF → upload → AI reading → batch review. AI failure opens the manual form. */
export function DocumentSubmission({ paymentMethods, multiMonthSlots = null, send = (...a) => fetch(...a) }: {
  paymentMethods: PaymentMethodOption[];
  /** `null`: the plan does not import several files at once. */
  multiMonthSlots?: number | null;
  send?: typeof fetch;
}) {
  const router = useRouter();
  const [paymentMethodId, setPaymentMethodId] = useState('');
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [batch, setBatch] = useState<BatchForReview | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  async function read(id: string) {
    setReading(true);
    setFailure(null);
    const r = await requestJson(send, `/api/documents/${id}/process`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payment_method_id: paymentMethodId === '' ? null : paymentMethodId }) });
    const json = r.body as Response;
    setReading(false);
    if ('error' in json) setFailure(json.error.message);
    else if (json.type === 'batch') setBatch(json);
    else if (json.type === 'failure') setFailure(json.text);
    else setFailure('Não encontrei esse arquivo.');
  }

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor="document-payment-method" className={LABEL}>De qual conta ou cartão é o documento?</label>
      <select id="document-payment-method" className={FIELD} value={paymentMethodId} onChange={(e) => setPaymentMethodId(e.target.value)}>
        <option value="">Não sei (eu pergunto depois)</option>
        {paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <FileSelector send={send} onSend={(id) => setDocumentId(id)} onBlocked={setFailure} />
      {multiMonthSlots !== null && <MultiImport slots={multiMonthSlots} paymentMethodId={paymentMethodId === '' ? null : paymentMethodId} send={send} />}
      {documentId !== null && batch === null && !reading && <Button type="button" className="h-12" onClick={() => void read(documentId)}>Ler o documento</Button>}
      {reading && <p role="status" className="text-muted">Lendo o documento…</p>}
      {failure !== null && (
        <section aria-label="Lançar manualmente" className="flex flex-col gap-2 rounded-2xl bg-white p-4">
          <p role="alert">{failure}</p>
          <TransactionForm paymentMethods={paymentMethods} onChange={() => router.refresh()} />
        </section>
      )}
      {batch !== null && <BatchReview batch={batch} onDecide={() => router.refresh()} />}
    </div>
  );
}
