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
import { Folded } from './folded';
import { InstallmentsSection } from './installments-section';
import { PaidList } from './paid-list';
import { PayableRow } from './payable-row';
import { PaymentForm } from './payment-form';
import { RegisterSection } from './register-section';
import { billsHeadline, billsSubtitle, nextSummary, payableName, previousSummary } from './wording';

interface Props {
  bills: Bills;
  today: CivilDate;
  paymentMethods: PaymentMethodOption[];
  send?: typeof fetch;
}

interface Done {
  message: string;
  /** The payment just recorded, while it can be undone from the message. */
  payment: { id: string; name: string } | null;
}

/** Contas: what is due and what ends. */
export function BillsPanel({ bills, today, paymentMethods, send = (...a) => fetch(...a) }: Props) {
  const router = useRouter();
  const [paying, setPaying] = useState<Payable | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const undo = usePost(send, () => router.refresh());
  const { previous, current, next, accounts, installments, debts } = bills;
  const month = referenceMonthOf(today);

  const undoPayment = async (id: string, name: string) => {
    setDone(null);
    if (await undo.post(`/api/transactions/${id}/undo`)) setDone({ message: `${name}: pagamento desfeito.`, payment: null });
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
        {done?.payment && <button type="button" disabled={undo.sending} className={`${BUTTON_TEXT} flex-none`} onClick={() => void undoPayment(done.payment!.id, done.payment!.name)}>Desfazer</button>}
      </div>
      <FormError message={undo.error} />
      {rows(current)}
      <PaidList month={current} disabled={undo.sending} onUndo={(id, name) => void undoPayment(id, name)} />
      {previous.unpaid.length > 0 && (
        <Folded summary={previousSummary(previous)}>
          <p className="m-0 pb-3 text-[15px] leading-[1.4] text-muted">Não entram mais na projeção. Se já pagou, anote; se ainda deve, o saldo real vai ficar menor.</p>
          {rows(previous)}
        </Folded>
      )}
      {next.unpaid.length > 0 && <Folded summary={nextSummary(next)} open={current.unpaid.length === 0}>{rows(next)}</Folded>}
      <div className="border-t border-line-light" />
      <InstallmentsSection installments={installments} today={month} />
      <DebtsSection debts={debts} today={month} />
      <RegisterSection paymentMethods={paymentMethods} onChange={() => router.refresh()} send={send} />
      {paying !== null && (
        <Sheet label="Anotar pagamento" onDismiss={() => setPaying(null)}>
          <PaymentForm
            item={paying} accounts={accounts} today={today} send={send}
            onSaved={(id, repeated) => {
              const name = payableName(paying);
              setPaying(null);
              setDone({ message: repeated ? `${name}: já tinha sido anotado na primeira tentativa.` : `${name}: pagamento anotado.`, payment: { id, name } });
              router.refresh();
            }}
          />
        </Sheet>
      )}
    </div>
  );
}
