'use client';

import Link from 'next/link';
import { useState } from 'react';
import { requestJson } from '../../client/request-json';
import type { PaymentMethodOption } from '../accounts/transaction-form';
import { BUTTON_CONTORNO, CARD, TITLE_SECAO } from '../styles';
import type { ItemReview } from './batch-review';

interface Props {
  batchId: string;
  paymentMethods: PaymentMethodOption[];
  onAssign: (items: ItemReview[]) => void;
  onBusyChange?: (busy: boolean) => void;
  send: typeof fetch;
}

/** The document was read without an account or card: asks before the review, because no line can be recorded without one. */
export function PaymentMethodStep({ batchId, paymentMethods, onAssign, onBusyChange, send }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function changeBusy(value: boolean) {
    setBusy(value);
    onBusyChange?.(value);
  }

  async function assign(paymentMethodId: string) {
    changeBusy(true);
    setError(null);
    const r = await requestJson<{ items: ItemReview[] }>(send, `/api/batches/${batchId}/payment-method`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payment_method_id: paymentMethodId }),
    });
    changeBusy(false);
    if (r.ok && r.body.items) onAssign(r.body.items);
    else setError(r.body.error?.message ?? 'Não deu para usar essa conta agora.');
  }

  return (
    <section aria-labelledby="title-payment-method" className={CARD}>
      <h2 id="title-payment-method" className={TITLE_SECAO}>De qual conta ou cartão é o documento?</h2>
      {paymentMethods.map((m) => <button key={m.id} type="button" className={BUTTON_CONTORNO} disabled={busy} onClick={() => void assign(m.id)}>{m.name}</button>)}
      {paymentMethods.length === 0 && (
        <>
          <p className="m-0">Você ainda não tem conta nem cartão aqui. Depois de cadastrar, envie o mesmo arquivo de novo: os lançamentos lidos ficam guardados por 7 dias.</p>
          <Link href="/accounts" className={BUTTON_CONTORNO}>Cadastrar em Contas</Link>
        </>
      )}
      {error !== null && <p role="alert" className="m-0">{error}</p>}
    </section>
  );
}
