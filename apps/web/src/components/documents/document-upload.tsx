'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { ReferenceMonth } from '@dape/core';
import { requestJson } from '../../client/request-json';
import { TransactionForm } from '../accounts/transaction-form';
import type { PaymentMethodOption } from '../accounts/transaction-form';
import { Button } from '../button';
import { fullMonth } from '../months';
import { BUTTON_CONTORNO, FIELD, LABEL } from '../styles';
import { useReportDocumentBusy } from './document-busy';
import { FileSelector } from './file-selector';

type Response = { type: 'batch'; batchId: string } | { type: 'failure'; reason: string; text: string; months?: ReferenceMonth[] } | { type: 'not_found' } | { error: { message: string } };

const METHOD = 'De qual conta ou cartão é o documento?';

/** Photo, PDF or spreadsheet → upload → reading → the review, on its own screen. A reading that fails opens the manual form. */
export function DocumentSubmission({ paymentMethods, send = (...a) => fetch(...a) }: { paymentMethods: PaymentMethodOption[]; send?: typeof fetch }) {
  const router = useRouter();
  const [paymentMethodId, setPaymentMethodId] = useState('');
  const [months, setMonths] = useState<ReferenceMonth[]>([]);
  const [month, setMonth] = useState('');
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [reading, setReading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  useReportDocumentBusy(uploading || reading);

  function startOver(nextDocumentId: string | null) {
    setDocumentId(nextDocumentId);
    setMonths([]);
    setMonth('');
    setNotice(null);
    setFailure(null);
  }

  /** The month was asked because of the card chosen before. */
  function chooseMethod(id: string) {
    setPaymentMethodId(id);
    setNotice(null);
    setMonths([]);
    setMonth('');
  }

  const review = (batchId: string) => router.push(`/documents/${batchId}`);

  async function read(id: string) {
    setReading(true);
    setNotice(null);
    setFailure(null);
    const r = await requestJson(send, `/api/documents/${id}/process`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payment_method_id: paymentMethodId === '' ? null : paymentMethodId, ...(month !== '' && { statement_month: month }) }) });
    const json = r.body as Response;
    setReading(false);
    if ('error' in json) setFailure(json.error.message);
    else if (json.type === 'batch') review(json.batchId);
    else if (json.type === 'not_found') setFailure('Não encontrei esse arquivo.');
    else if (json.reason === 'choose_method') setNotice(`Para ler uma planilha, responda antes: “${METHOD}”`);
    else if (json.reason === 'choose_month' && json.months) {
      setMonths(json.months);
      setNotice(json.text);
    } else setFailure(json.text);
  }

  async function reopen(batchId: string) {
    startOver(null);
    setReading(true);
    const r = await requestJson<{ items: unknown[] }>(send, `/api/batches/${batchId}/reopen`, { method: 'POST' });
    setReading(false);
    if (r.ok && r.body.items) review(batchId);
    else setFailure(r.body.error?.message ?? 'Não deu para abrir os lançamentos agora.');
  }

  return (
    <div className="flex flex-col gap-3">
      <Link href="/documents/statements" className={`${BUTTON_CONTORNO} min-h-12 bg-white`}>Enviar as 3 últimas faturas</Link>
      <p className="m-0 text-[15px] leading-[1.4] text-muted">Com elas eu vejo o seu padrão de gastos. Para outro documento, escolha abaixo.</p>
      <label htmlFor="document-payment-method" className={LABEL}>{METHOD}</label>
      <select id="document-payment-method" className={FIELD} value={paymentMethodId} onChange={(e) => chooseMethod(e.target.value)}>
        <option value="">Não sei (eu pergunto depois)</option>
        {paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <FileSelector send={send} onSend={startOver} onDuplicate={(id) => void reopen(id)} onBusyChange={setUploading} disabled={reading} />
      {months.length > 0 && (
        <>
          <label htmlFor="document-month" className={LABEL}>Em que mês essa fatura vence?</label>
          <select id="document-month" className={FIELD} value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="">Escolha o mês</option>
            {months.map((m) => <option key={m} value={m}>{fullMonth(m)} de {m.slice(0, 4)}</option>)}
          </select>
        </>
      )}
      {documentId !== null && !reading && <Button type="button" className="h-12" disabled={months.length > 0 && month === ''} onClick={() => void read(documentId)}>Ler o documento</Button>}
      {reading && <p role="status" className="text-muted">Lendo o documento…</p>}
      {notice !== null && <p role="alert" className="m-0 rounded-xl bg-white px-4 py-3">{notice}</p>}
      {failure !== null && (
        <section aria-label="Lançar manualmente" className="flex flex-col gap-2 rounded-2xl bg-white p-4">
          <p role="alert">{failure}</p>
          <TransactionForm paymentMethods={paymentMethods} onChange={() => router.refresh()} />
        </section>
      )}
    </div>
  );
}
