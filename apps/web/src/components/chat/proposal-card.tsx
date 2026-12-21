'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { Button } from '../button';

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

  const lines = [card.amount === null ? null : `${card.amount}${card.installments > 1 ? ` em ${card.installments}x` : ''}`, card.date, card.paymentMethod].filter((x) => x !== null);

  return (
    <article aria-label={`Proposta: ${card.description}`} className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm">
      <p className="font-bold">{card.description}</p>
      <p className="text-sm text-[var(--cor-texto-2)]">{card.amount === null ? 'Falta o valor.' : lines.join(' · ')}</p>
      {state === 'pending' && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={busy || card.amount === null} onClick={() => void confirm()}>Está certo</Button>
          <Link href="/accounts" className="inline-flex min-h-11 items-center px-4 font-bold underline">Corrigir</Link>
        </div>
      )}
      {state === 'confirmed' && (
        <div className="flex flex-wrap items-center gap-2">
          <span role="status">Anotado.</span>
          <Button type="button" disabled={busy} onClick={() => void undo()}>Desfazer</Button>
        </div>
      )}
      {state === 'undone' && <p role="status">Desfeito. Nada foi apagado: o lançamento só saiu das contas.</p>}
      {state === 'unavailable' && <p role="status">Essa proposta não está mais disponível.</p>}
      {error !== null && (
        <div role="alert">
          <p>{error}</p>
          {error.startsWith('Parece') && <Button type="button" onClick={() => void confirm(true)}>Lançar mesmo assim</Button>}
        </div>
      )}
    </article>
  );
}
