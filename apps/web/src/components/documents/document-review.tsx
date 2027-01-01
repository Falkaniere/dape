'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { CategoryOption } from '@/categories';
import type { PaymentMethodOption } from '../accounts/transaction-form';
import { BUTTON_CONTORNO } from '../styles';
import { BatchReview } from './batch-review';
import type { BatchForReview, ItemReview } from './batch-review';
import { PaymentMethodStep } from './payment-method-step';

const needsPaymentMethod = (items: readonly ItemReview[]): boolean => items.some((i) => i.missing.some((m) => m.field === 'paymentMethod'));

function Exits() {
  return (
    <div className="flex flex-col gap-2.5 pt-6">
      <Link href="/spending" className="flex min-h-12 items-center justify-center rounded-xl bg-accent px-6 font-bold text-plum no-underline">Ver em Gastos</Link>
      <Link href="/chat" className={`${BUTTON_CONTORNO} min-h-12 bg-white`}>Voltar para a Conversa</Link>
    </div>
  );
}

/** Conferir fatura: which account or card it is from, when it was not said, and then the lines. */
export function DocumentReview({ batch: initial, paymentMethods, categories, send = (...a) => fetch(...a) }: { batch: BatchForReview; paymentMethods: PaymentMethodOption[]; categories?: readonly CategoryOption[]; send?: typeof fetch }) {
  const [batch, setBatch] = useState(initial);
  const [askMethod, setAskMethod] = useState(() => needsPaymentMethod(initial.items));
  const [recorded, setRecorded] = useState(false);

  if (batch.items.length === 0) {
    return (
      <>
        <p className="m-0 text-base leading-[1.5]">Não há mais linhas deste documento para conferir.</p>
        <Exits />
      </>
    );
  }
  if (askMethod) {
    return (
      <PaymentMethodStep
        batchId={batch.batchId} paymentMethods={paymentMethods} send={send}
        onAssign={(items) => {
          setBatch({ ...batch, items });
          setAskMethod(false);
        }}
      />
    );
  }
  return (
    <>
      <BatchReview batch={batch} send={send} {...(categories && { categories })} onDecide={(r) => setRecorded(r.confirmed > 0)} />
      {recorded && <Exits />}
    </>
  );
}
