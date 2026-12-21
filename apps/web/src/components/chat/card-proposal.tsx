'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { Button } from '../button';
import { BUTTON_OUTLINE, BUTTON_TEXT } from '../styles';

export interface CardData {
  id: string;
  status: 'pending' | 'confirmed' | 'discarded' | 'expired';
  entryId: string | null;
  description: string;
  value: string | null;
  installments: number;
  date: string | null;
  method: string | null;
}

interface Props {
  card: CardData;
  toChange?: () => void;
  send?: typeof fetch;
}

type State = 'pending' | 'confirmed' | 'undone' | 'unavailable';

function stateInitial(s: CardData['status']): State {
  return s === 'confirmed' ? 'confirmed' : s === 'pending' ? 'pending' : 'unavailable';
}

/** Proposal card: "Está certo" confirms, "Corrigir" opens the manual form, "Desfazer" shows up after confirming. */
export function CardProposal({ card, toChange, send = (...a) => fetch(...a) }: Props) {
  const key = useRef(crypto.randomUUID());
  const [state, setState] = useState<State>(stateInitial(card.status));
  const [entryId, setEntryId] = useState(card.entryId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm(sameSo = false) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await send(`/api/proposals/${card.id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key.current },
      body: JSON.stringify({ confirm_anyway: sameSo }),
    });
    const body = (await r.json()) as { entry_id?: string; error?: { message: string }; suspicious?: string[] };
    setBusy(false);
    if (r.status === 201 || r.status === 200) {
      setEntryId(body.entry_id ?? null);
      setState('confirmed');
      toChange?.();
    } else if (r.status === 409 && body.suspicious) {
      setError(`Parece que isso já foi lançado: ${body.suspicious.join(' ')}`);
    } else setError(body.error?.message ?? 'Não deu para confirmar agora.');
  }

  async function undo() {
    if (busy || entryId === null) return;
    setBusy(true);
    const r = await send(`/api/entries/${entryId}/undo`, { method: 'POST' });
    setBusy(false);
    if (r.ok) {
      setState('undone');
      toChange?.();
    } else setError('Não deu para desfazer agora.');
  }

  const valueLarge = card.value === null ? null : `${card.value}${card.installments > 1 ? ` em ${card.installments}x` : ''}`;
  const details = [card.date, card.method].filter((x) => x !== null);

  return (
    <article
      aria-label={`Proposta: ${card.description}`}
      className="flex w-[300px] max-w-full flex-col gap-2 rounded-[4px_18px_18px_18px] bg-white px-4 py-3.5 text-base leading-[1.4] text-plum"
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="m-0">{card.description}</p>
        {valueLarge !== null && <p className="m-0 font-title text-2xl font-bold whitespace-nowrap">{valueLarge}</p>}
      </div>
      <p className="m-0 border-t border-line-clara pt-2 text-text-2">{card.value === null ? 'Falta o valor.' : details.join(' · ')}</p>
      {state === 'pending' && (
        <div className="flex gap-2">
          <Button type="button" className="h-[46px] flex-1 rounded-[10px]" disabled={busy || card.value === null} onClick={() => void confirm()}>Está certo</Button>
          <Link href="/accounts" className={`${BUTTON_OUTLINE} h-[46px] flex-1`}>Corrigir</Link>
        </div>
      )}
      {state === 'confirmed' && (
        <div className="flex flex-wrap items-center gap-4">
          <span role="status" className="font-bold">Anotado.</span>
          <button type="button" disabled={busy} onClick={() => void undo()} className={BUTTON_TEXT}>Desfazer</button>
        </div>
      )}
      {state === 'undone' && <p role="status" className="m-0 text-text-2">Desfeito. Nada foi apagado: o lançamento só saiu das contas.</p>}
      {state === 'unavailable' && <p role="status" className="m-0 text-text-2">Essa proposta não está mais disponível.</p>}
      {error !== null && (
        <div role="alert" className="flex flex-col gap-2">
          <p className="m-0">{error}</p>
          {error.startsWith('Parece') && <Button type="button" onClick={() => void confirm(true)}>Lançar mesmo assim</Button>}
        </div>
      )}
    </article>
  );
}
