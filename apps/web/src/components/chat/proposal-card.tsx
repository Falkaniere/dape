'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { Button } from '../button';
import { BUTTON_CONTORNO, BUTTON_TEXT } from '../styles';

export interface ProposalCardInfo {
  id: string;
  status: 'pending' | 'confirmed' | 'discarded' | 'expired';
  transactionId: string | null;
  description: string;
  amount: string | null;
  installments: number;
  date: string | null;
  paymentMethod: string | null;
}

interface Props {
  card: ProposalCardInfo;
  onChange?: () => void;
  send?: typeof fetch;
}

type State = 'pending' | 'confirmed' | 'undone' | 'unavailable';

function initialState(s: ProposalCardInfo['status']): State {
  return s === 'confirmed' ? 'confirmed' : s === 'pending' ? 'pending' : 'unavailable';
}

/** Proposal card: "Está certo" confirms, "Corrigir" opens the manual form, "Desfazer" appears after confirming. */
export function ProposalCard({ card, onChange, send = (...a) => fetch(...a) }: Props) {
  const key = useRef(crypto.randomUUID());
  const [state, setState] = useState<State>(initialState(card.status));
  const [transactionId, setTransactionId] = useState(card.transactionId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm(anyway = false) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await send(`/api/proposals/${card.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key.current },
      body: JSON.stringify({ confirm_anyway: anyway }),
    });
    const body = (await r.json()) as { transaction_id?: string; error?: { message: string }; suspicions?: string[] };
    setBusy(false);
    if (r.status === 201 || r.status === 200) {
      setTransactionId(body.transaction_id ?? null);
      setState('confirmed');
      onChange?.();
    } else if (r.status === 409 && body.suspicions) {
      setError(`Parece que isso já foi lançado: ${body.suspicions.join(' ')}`);
    } else setError(body.error?.message ?? 'Não deu para confirmar agora.');
  }

  async function undo() {
    if (busy || transactionId === null) return;
    setBusy(true);
    const r = await send(`/api/transactions/${transactionId}/undo`, { method: 'POST' });
    setBusy(false);
    if (r.ok) {
      setState('undone');
      onChange?.();
    } else setError('Não deu para desfazer agora.');
  }

  const largeAmount = card.amount === null ? null : `${card.amount}${card.installments > 1 ? ` em ${card.installments}x` : ''}`;
  const detalhes = [card.date, card.paymentMethod].filter((x) => x !== null);

  return (
    <article
      aria-label={`Proposta: ${card.description}`}
      className="flex w-[300px] max-w-full flex-col gap-2 rounded-[4px_18px_18px_18px] bg-white px-4 py-3.5 text-base leading-[1.4] text-plum"
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="m-0">{card.description}</p>
        {largeAmount !== null && <p className="m-0 font-heading text-2xl font-bold whitespace-nowrap">{largeAmount}</p>}
      </div>
      <p className="m-0 border-t border-line-light pt-2 text-muted">{card.amount === null ? 'Falta o valor.' : detalhes.join(' · ')}</p>
      {state === 'pending' && (
        <div className="flex gap-2">
          <Button type="button" className="h-[46px] flex-1 rounded-[10px]" disabled={busy || card.amount === null} onClick={() => void confirm()}>Está certo</Button>
          <Link href="/accounts" className={`${BUTTON_CONTORNO} h-[46px] flex-1`}>Corrigir</Link>
        </div>
      )}
      {state === 'confirmed' && (
        <div className="flex flex-wrap items-center gap-4">
          <span role="status" className="font-bold">Anotado.</span>
          <button type="button" disabled={busy} onClick={() => void undo()} className={BUTTON_TEXT}>Desfazer</button>
        </div>
      )}
      {state === 'undone' && <p role="status" className="m-0 text-muted">Desfeito. Nada foi apagado: o lançamento só saiu das contas.</p>}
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
