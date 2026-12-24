'use client';

import { useEffect, useRef, useState } from 'react';
import { requestJson } from '../../client/request-json';
import { TransactionForm } from '../accounts/transaction-form';
import type { CreatedTransaction, PaymentMethodOption } from '../accounts/transaction-form';
import type { TransactionDraft } from '@/server/validation/transaction-input';
import { Button } from '../button';
import { BUTTON_CONTORNO, BUTTON_TEXT } from '../styles';
import { CategoryPicker } from './category-picker';

export interface ProposalCardInfo {
  id: string;
  status: 'pending' | 'confirmed' | 'discarded' | 'expired';
  transactionId: string | null;
  description: string;
  amount: string | null;
  installments: number;
  date: string | null;
  paymentMethod: string | null;
  /** Starting values of the correction form; `null` for the types the form does not have (transfer, debt payment…). */
  correction: TransactionDraft | null;
}

interface Props {
  card: ProposalCardInfo;
  paymentMethods?: PaymentMethodOption[];
  onChange?: () => void;
  send?: typeof fetch;
}

type State = 'pending' | 'correcting' | 'confirmed' | 'undone' | 'discarded' | 'unavailable';

function initialState(s: ProposalCardInfo['status']): State {
  return s === 'expired' ? 'unavailable' : s;
}

/** Proposal card: "Está certo" confirms, "Corrigir" opens the form filled in, right here, "Desfazer" appears after confirming. */
export function ProposalCard({ card, paymentMethods = [], onChange, send = (...a) => fetch(...a) }: Props) {
  const key = useRef(crypto.randomUUID());
  const [state, setState] = useState<State>(initialState(card.status));
  const [transactionId, setTransactionId] = useState(card.transactionId);
  const originalCategory = card.correction?.category ?? null;
  const [category, setCategory] = useState(originalCategory);
  const [correctedSummary, setCorrectedSummary] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Opening, closing and saving a correction unmount the focused button: keyboard focus moves to what replaced it.
  const focusTarget = useRef<HTMLElement | null>(null);
  const moveFocus = useRef(false);
  const takeFocus = (element: HTMLElement | null) => { focusTarget.current = element ?? focusTarget.current; };

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    focusTarget.current?.focus();
  }, [state]);

  async function confirm(anyway = false) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await requestJson<{ transaction_id: string; suspicions: string[] }>(send, `/api/proposals/${card.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key.current },
      body: JSON.stringify({ confirm_anyway: anyway, ...(category !== originalCategory && { category }) }),
    });
    const { body } = r;
    setBusy(false);
    if (r.status === 201 || r.status === 200) {
      setTransactionId(body.transaction_id ?? null);
      setState('confirmed');
      onChange?.();
    } else if (r.status === 409 && body.suspicions) {
      setError(`Parece que isso já foi lançado: ${body.suspicions.join(' ')}`);
    } else setError(body.error?.message ?? 'Não deu para confirmar agora.');
  }

  function corrected(saved: CreatedTransaction) {
    moveFocus.current = true;
    setTransactionId(saved.transactionId);
    setCorrectedSummary(saved.summary);
    setState('confirmed');
    onChange?.();
  }

  function toggleCorrection(open: boolean) {
    setError(null);
    moveFocus.current = true;
    setState(open ? 'correcting' : 'pending');
  }

  async function undo() {
    if (busy || transactionId === null) return;
    setBusy(true);
    setError(null);
    const r = await requestJson(send, `/api/transactions/${transactionId}/undo`, { method: 'POST' });
    setBusy(false);
    if (r.ok) {
      setState('undone');
      onChange?.();
    } else setError(r.body.error?.message ?? 'Não deu para desfazer agora.');
  }

  const largeAmount = card.amount === null ? null : `${card.amount}${card.installments > 1 ? ` em ${card.installments}x` : ''}`;
  const hasCategory = card.correction?.type === 'expense';
  const amountText = largeAmount !== null && <p className="m-0 font-heading text-2xl font-bold whitespace-nowrap">{largeAmount}</p>;
  const detalhes = [card.date, card.paymentMethod].filter((x) => x !== null);

  return (
    <article
      aria-label={`Proposta: ${card.description}`}
      className="flex w-[300px] max-w-full flex-col gap-2 rounded-[4px_18px_18px_18px] bg-white px-4 py-3.5 text-base leading-[1.4] text-plum"
    >
      {correctedSummary !== null ? <p className="m-0">{correctedSummary}</p> : (
        <>
          {hasCategory && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <CategoryPicker value={category} disabled={busy} {...(state === 'pending' ? { onChange: setCategory } : {})} />
              {amountText}
            </div>
          )}
          <div className="flex items-baseline justify-between gap-3">
            <p className="m-0">{card.description}</p>
            {!hasCategory && amountText}
          </div>
          <p className="m-0 border-t border-line-light pt-2 text-muted">{card.amount === null ? 'Falta o valor.' : detalhes.join(' · ')}</p>
        </>
      )}
      {state === 'pending' && (
        <div className="flex gap-2">
          <Button type="button" className="h-[46px] flex-1 rounded-[10px]" disabled={busy || card.amount === null} onClick={() => void confirm()}>Está certo</Button>
          <button type="button" className={`${BUTTON_CONTORNO} h-[46px] flex-1`} disabled={busy} onClick={() => toggleCorrection(true)} ref={takeFocus}>Corrigir</button>
        </div>
      )}
      {state === 'correcting' && (
        <div ref={takeFocus} tabIndex={-1} className="flex flex-col gap-2 border-t border-line-light pt-3">
          {card.correction === null
            ? <p className="m-0">Escreva na conversa o que está errado, e eu preparo de novo.</p>
            : <TransactionForm title="Corrigir lançamento" paymentMethods={paymentMethods} initial={{ ...card.correction, category }} replacesProposalId={card.id} onSaved={corrected} send={send} />}
          <button type="button" onClick={() => toggleCorrection(false)} className={BUTTON_TEXT}>Voltar</button>
        </div>
      )}
      {state === 'confirmed' && (
        <div className="flex flex-wrap items-center gap-4">
          <span role="status" className="font-bold">Anotado.</span>
          <button type="button" disabled={busy} onClick={() => void undo()} className={BUTTON_TEXT} ref={takeFocus}>Desfazer</button>
        </div>
      )}
      {state === 'undone' && <p role="status" className="m-0 text-muted">Desfeito. Nada foi apagado: o lançamento só saiu das contas.</p>}
      {state === 'discarded' && <p role="status" className="m-0 text-muted">Você corrigiu ou descartou essa proposta.</p>}
      {state === 'unavailable' && <p role="status" className="m-0 text-muted">Essa proposta não está mais disponível.</p>}
      {error !== null && (
        <div role="alert" className="flex flex-col gap-2">
          <p className="m-0">{error}</p>
          {error.startsWith('Parece') && <Button type="button" onClick={() => void confirm(true)}>Lançar mesmo assim</Button>}
        </div>
      )}
    </article>
  );
}
