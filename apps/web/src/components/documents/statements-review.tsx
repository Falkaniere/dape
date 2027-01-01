'use client';

import { useEffect, useRef, useState } from 'react';
import type { CategoryOption } from '@/categories';
import { requestJson } from '../../client/request-json';
import type { Statement } from '../../client/statements/read-statement';
import { Button } from '../button';
import { StatementCardStep } from '../first-run/statement-card-step';
import type { NamedRecord } from '../first-run/statement-card-step';
import { fullMonth } from '../months';
import { BUTTON_CONTORNO, CARD } from '../styles';
import { BatchReview } from './batch-review';
import type { BatchForReview, ItemReview } from './batch-review';

interface Props {
  /** Oldest first: the next one only recognizes an installment that the previous one recorded. */
  statements: readonly Statement[];
  accounts: NamedRecord[];
  cards: NamedRecord[];
  categories: readonly CategoryOption[];
  /** The batches with something recorded. */
  onDone: (recorded: string[]) => void;
  send: typeof fetch;
}

const needsCard = (s: Statement): boolean => s.items.some((i) => i.missing.some((m) => m.field === 'paymentMethod'));
const fold = (text: string): string => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
/** The due date moves over weekends and holidays. */
const SAME_DUE_DAY = 4;
/** Whether both statements say the same about their card. In doubt the card is asked again: a purchase on the wrong card is hard to undo. */
function sameCard(a: Statement, b: Statement): boolean {
  if (!a.card || !b.card || fold(a.card.name) !== fold(b.card.name)) return false;
  return a.card.dueDay !== null && b.card.dueDay !== null && Math.abs(a.card.dueDay - b.card.dueDay) <= SAME_DUE_DAY;
}
const monthOf = (s: Statement): string => fullMonth(s.statementMonth).toLowerCase();

/** One review after the other. The card is asked once, unless a statement looks like another card's. Each one is compared with what is recorded only when it opens. */
export function StatementsReview({ statements, accounts, cards, categories, onDone, send }: Props) {
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<{ card: NamedRecord; from: Statement } | null>(null);
  const progress = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState<BatchForReview | null>(null);
  const [recorded, setRecorded] = useState<string[]>([]);
  const [decided, setDecided] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const current = statements[index] as Statement;
  const next = statements[index + 1];
  const cardId = answer !== null && sameCard(answer.from, current) ? answer.card.id : null;
  const asksCard = needsCard(current) && cardId === null && open === null;
  const known = answer === null || cards.some((c) => c.id === answer.card.id) ? cards : [...cards, answer.card];

  useEffect(() => {
    if (asksCard || open !== null) return;
    let stale = false;
    const [path, body] = needsCard(current) ? ['payment-method', { payment_method_id: cardId }] as const : ['reopen', null] as const;
    void requestJson<{ items: ItemReview[] }>(send, `/api/batches/${current.batchId}/${path}`, {
      method: 'POST', ...(body !== null && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    }).then((r) => {
      if (stale) return;
      if (r.ok && r.body.items) {
        setOpen({ ...current, items: r.body.items });
        if (cardId !== null) setAnswer((a) => a && { card: a.card, from: current });
      }
      else setError(r.body.error?.message ?? 'Não deu para abrir essa fatura agora.');
    });
    return () => { stale = true; };
  }, [asksCard, open, current, cardId, send, attempt]);

  function goOn() {
    if (next === undefined) return onDone(recorded);
    setIndex(index + 1);
    setOpen(null);
    setDecided(false);
    progress.current?.focus();
    window.scrollTo?.({ top: 0 });
  }

  return (
    <div className="flex flex-col gap-4">
      <p ref={progress} tabIndex={-1} className="m-0 text-[15px] text-muted">
        Fatura {index + 1} de {statements.length}, de {monthOf(current)}{open !== null && answer?.from === current && `. Cartão: ${answer.card.name}`}
      </p>
      {asksCard && (
        <StatementCardStep
          key={current.batchId} batchId={current.batchId} draft={current.card ?? null} accounts={accounts} cards={known} send={send}
          onAssign={(items, card) => {
            setOpen({ ...current, items });
            setAnswer({ card, from: current });
          }}
        />
      )}
      {!asksCard && open === null && error === null && <p role="status" className="m-0">Abrindo a fatura de {monthOf(current)}…</p>}
      {error !== null && (
        <div className={CARD}>
          <p role="alert" className="m-0">{error}</p>
          <button type="button" className={BUTTON_CONTORNO} onClick={() => { setError(null); setAttempt(attempt + 1); }}>Tentar de novo</button>
        </div>
      )}
      {open !== null && (
        <BatchReview
          key={open.batchId} batch={open} categories={categories} send={send}
          onDecide={(r) => {
            setDecided(true);
            if (r.confirmed > 0) setRecorded((ids) => [...ids, open.batchId]);
          }}
          onReopen={() => setDecided(false)}
        />
      )}
      {decided && <Button type="button" className="min-h-12" onClick={goOn}>{next === undefined ? 'Continuar' : `Conferir a fatura de ${monthOf(next)}`}</Button>}
    </div>
  );
}
