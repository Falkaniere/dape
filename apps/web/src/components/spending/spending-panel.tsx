'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { CivilDate } from '@dape/core';
import type { Discrepancy } from '@/server/ports/discrepancies-repository';
import type { Spending, SpendingCategory, SpendingItem, SpendingPerson } from '@/server/use-cases/spending/get-spending';
import { ALREADY_SAVED, TransactionForm } from '../accounts/transaction-form';
import type { PaymentMethodOption } from '../accounts/transaction-form';
import { FormError } from '../first-run/form-field';
import { Sheet } from '../sheet';
import { BUTTON_TEXT } from '../styles';
import { CategoryRow } from './category-row';
import { CeilingForm } from './ceiling-form';
import { ClassifyList } from './classify-list';
import { DiscrepancyList } from './discrepancy-list';
import { PaybackForm } from './payback-form';
import { PersonSection } from './person-section';
import { TransactionList } from './transaction-list';
import { TransactionRow } from './transaction-row';
import { usePost } from '../use-post';
import { headline, leftInTotal, periodInWords, totalInWords } from './wording';

type Open =
  | { type: 'ceiling'; category: SpendingCategory | null }
  | { type: 'classify' }
  | { type: 'payback'; person: SpendingPerson }
  | { type: 'correct'; item: SpendingItem };

const SHEET_LABELS: Record<Open['type'], string> = { ceiling: 'Teto da categoria', classify: 'Classificar gastos', payback: 'Anotar pagamento', correct: 'Corrigir lançamento' };

interface Props {
  spending: Spending;
  discrepancies?: Discrepancy[];
  today: CivilDate;
  paymentMethods: PaymentMethodOption[];
  send?: typeof fetch;
}

/** Gastos: what weighs, by category; then other people's purchases; then every transaction. */
export function SpendingPanel({ spending, discrepancies = [], today, paymentMethods, send = (...a) => fetch(...a) }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState<Open | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const finish = (message: string | null) => {
    setDone(message);
    setOpen(null);
    router.refresh();
  };
  const undoPayment = usePost(send, () => finish('Pagamento desfeito.'));
  const { categories, categoryOptions: options, people } = spending;
  const total = leftInTotal(spending);
  const accounts = paymentMethods.filter((m) => m.type === 'account');

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pt-3 pb-8 lg:pt-6">
      <p className="m-0 pb-1.5 text-base text-muted">{periodInWords(spending)}</p>
      <h1 className="m-0 pb-4 font-heading text-[32px] leading-[1.15] font-bold text-balance break-words">{headline(spending)}</h1>
      {total !== null && <p className="m-0 -mt-2 pb-4 text-base leading-[1.45]">{total}</p>}
      <p role="status" className={done === null ? 'sr-only' : 'm-0 mb-3 rounded-xl bg-sky px-4 py-3'}>{done}</p>
      <DiscrepancyList discrepancies={discrepancies} onChanged={() => router.refresh()} send={send} />
      {categories.length > 0 && (
        <ul className="m-0 list-none p-0">
          {categories.map((c) => <CategoryRow key={c.id ?? ''} category={c} onOpen={() => setOpen(c.id === null ? { type: 'classify' } : { type: 'ceiling', category: c })} />)}
        </ul>
      )}
      <div className="border-t border-line-light pt-2 pb-3">
        {categories.some((c) => c.ceiling !== null) && <p className="m-0 text-[15px] text-muted">Toque em uma categoria para mudar o teto.</p>}
        <button type="button" className={BUTTON_TEXT} onClick={() => setOpen({ type: 'ceiling', category: null })}>Nova categoria</button>
      </div>
      {people.map((p) => <PersonSection key={p.nickname} person={p} basis={spending.basis} onPayback={() => setOpen({ type: 'payback', person: p })} onUndoPayment={(id) => void undoPayment.post(`/api/transactions/${id}/undo`)} />)}
      <FormError message={undoPayment.error} />
      <p className="m-0 border-t border-line-light pt-3.5 text-base leading-[1.55] text-muted">{totalInWords(spending)}</p>
      <TransactionList
        spending={spending} today={today}
        row={(item) => (
          <TransactionRow
            key={`${item.id}-${item.installment?.number ?? 0}`} item={item} options={options} send={send} onChanged={() => finish(null)}
            onUndone={() => finish(`Desfeito: ${item.description} saiu das contas.`)} onCorrect={() => setOpen({ type: 'correct', item })}
          />
        )}
      />
      {open !== null && (
        <Sheet label={SHEET_LABELS[open.type]} onDismiss={() => setOpen(null)}>
          {open.type === 'ceiling' && <CeilingForm category={open.category} options={options} period={spending.basis === 'month' ? 'mês' : 'fatura'} send={send} onSaved={() => finish(open.category === null ? 'Categoria salva. Ela aparece aqui quando tiver gasto ou teto.' : null)} />}
          {open.type === 'classify' && (
            <ClassifyList items={spending.toClassify} options={options} send={send} onSaved={() => router.refresh()} />
          )}
          {open.type === 'payback' && <PaybackForm person={open.person} accounts={accounts} send={send} onSaved={(repeated) => finish(repeated ? ALREADY_SAVED : `Anotado: ${open.person.nickname} pagou.`)} />}
          {open.type === 'correct' && open.item.correction !== null && (
            <TransactionForm
              title="Corrigir lançamento" paymentMethods={paymentMethods} categories={options} initial={open.item.correction} replacesTransactionId={open.item.id} send={send}
              onSaved={({ repeated }) => finish(repeated ? ALREADY_SAVED : `Corrigido: ${open.item.description}.`)}
            />
          )}
        </Sheet>
      )}
    </div>
  );
}
