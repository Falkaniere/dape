'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { referenceMonthOf } from '@dape/core';
import type { CivilDate, MonthPayables, Payable } from '@dape/core';
import type { Bills } from '@/server/use-cases/bills/get-bills';
import type { PaymentMethodOption } from '../accounts/transaction-form';
import { FormError } from '../first-run/form-field';
import { Sheet } from '../sheet';
import { BUTTON_TEXT } from '../styles';
import { usePost } from '../use-post';
import { DebtsSection } from './debts-section';
import { InstallmentsSection } from './installments-section';
import { OtherMonth } from './other-month';
import { PaidList } from './paid-list';
import { PayableRow } from './payable-row';
import { PaymentForm } from './payment-form';
import { RegisteredBills } from './registered-bills';
import { RegisterSection } from './register-section';
import { billsHeadline, billsSubtitle, payableTitle } from './wording';

interface Props {
  bills: Bills;
  today: CivilDate;
  paymentMethods: PaymentMethodOption[];
  send?: typeof fetch;
}

interface Done {
  message: string;
  /** What takes it back, while it can be undone from the message. */
  undo: { url: string; body?: object; message: string } | null;
}

/** Contas: what is due and what ends. */
export function BillsPanel({ bills, today, paymentMethods, send = (...a) => fetch(...a) }: Props) {
  const router = useRouter();
  const [paying, setPaying] = useState<Payable | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const undo = usePost(send, () => router.refresh());
  const { previous, current, next, accounts, cards, installments, debts, registered } = bills;
  const month = referenceMonthOf(today);

  const takeBack = async ({ url, body, message }: NonNullable<Done['undo']>) => {
    setDone(null);
    if (await undo.post(url, body)) setDone({ message, undo: null });
  };
  const ofPayment = (id: string, name: string) => ({ url: `/api/transactions/${id}/undo`, message: `${name}: pagamento desfeito.` });
  const onUndo = (id: string, name: string) => void takeBack(ofPayment(id, name));
  const finish = (message: string, back: NonNullable<Done['undo']>) => {
    setPaying(null);
    setDone({ message, undo: back });
    router.refresh();
  };
  const rows = ({ unpaid }: MonthPayables) => (
    <ul className="m-0 list-none p-0">{unpaid.map((p) => <PayableRow key={`${p.kind}-${p.id}-${p.dueAt}`} item={p} today={today} onPay={() => setPaying(p)} />)}</ul>
  );

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pt-3 pb-8 lg:pt-6">
      <h1 className="m-0 pb-3 font-heading text-[32px] leading-[1.15] font-bold text-balance">{billsHeadline(current, today)}</h1>
      <p className="m-0 pb-3 text-[17px] text-muted">{billsSubtitle(current)}</p>
      <div role="status" className={done === null ? 'sr-only' : 'mb-3 flex items-center justify-between gap-3 rounded-xl bg-sky px-4 py-2'}>
        {done !== null && <span className="min-w-0 py-1 break-words">{done.message}</span>}
        {done?.undo && <button type="button" disabled={undo.sending} className={`${BUTTON_TEXT} flex-none`} onClick={() => void takeBack(done.undo!)}>Desfazer</button>}
      </div>
      <FormError message={undo.error} />
      {rows(current)}
      <PaidList month={current} disabled={undo.sending} onUndo={onUndo} />
      <OtherMonth month={previous} when="previous" disabled={undo.sending} onUndo={onUndo}>{rows(previous)}</OtherMonth>
      <OtherMonth month={next} when="next" open={current.unpaid.length === 0} disabled={undo.sending} onUndo={onUndo}>{rows(next)}</OtherMonth>
      <div className="border-t border-line-light" />
      <InstallmentsSection installments={installments} today={month} />
      <DebtsSection debts={debts} today={month} />
      <RegisteredBills bills={registered} onChange={() => router.refresh()} send={send} />
      <RegisterSection paymentMethods={paymentMethods} cards={cards} onChange={() => router.refresh()} send={send} />
      {paying !== null && (
        <Sheet label="Anotar pagamento" onDismiss={() => setPaying(null)}>
          <PaymentForm
            item={paying} accounts={accounts} today={today} send={send}
            onSaved={(id, repeated) => {
              const name = payableTitle(paying, today);
              finish(repeated ? `${name}: já tinha sido anotado na primeira tentativa.` : `${name}: pagamento anotado.`, ofPayment(id, name));
            }}
            onSettled={() => {
              const name = payableTitle(paying, today);
              finish(`${name}: não falta mais nada.`, { url: '/api/bills/settled-statements', body: { id: paying.id, settled: false }, message: `${name}: o resto voltou a ficar em aberto.` });
            }}
          />
        </Sheet>
      )}
    </div>
  );
}
