'use client';

import { useEffect, useState } from 'react';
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
const monthOf = (s: Statement): string => fullMonth(s.statementMonth).toLowerCase();

/** One review after the other. The card is asked once. Each one is compared with what is recorded only when it opens. */
export function StatementsReview({ statements, accounts, cards, categories, onDone, send }: Props) {
  const [index, setIndex] = useState(0);
  const [cardId, setCardId] = useState<string | null>(null);
  const [open, setOpen] = useState<BatchForReview | null>(null);
  const [recorded, setRecorded] = useState<string[]>([]);
  const [decided, setDecided] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const current = statements[index] as Statement;
  const next = statements[index + 1];
  const asksCard = needsCard(current) && cardId === null;

  useEffect(() => {
    if (asksCard || open !== null) return;
    let stale = false;
    const [path, body] = needsCard(current) ? ['payment-method', { payment_method_id: cardId }] as const : ['reopen', null] as const;
    void requestJson<{ items: ItemReview[] }>(send, `/api/batches/${current.batchId}/${path}`, {
      method: 'POST', ...(body !== null && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    }).then((r) => {
      if (stale) return;
      if (r.ok && r.body.items) setOpen({ ...current, items: r.body.items });
      else setError(r.body.error?.message ?? 'Não deu para abrir essa fatura agora.');
    });
    return () => { stale = true; };
  }, [asksCard, open, current, cardId, send, attempt]);

  function goOn() {
    if (next === undefined) return onDone(recorded);
    setIndex(index + 1);
    setOpen(null);
    setDecided(false);
    window.scrollTo?.({ top: 0 });
  }

  return (
    <div className="flex flex-col gap-4">
      {statements.length > 1 && <p className="m-0 text-[15px] text-muted">Fatura {index + 1} de {statements.length}</p>}
      {asksCard && (
        <StatementCardStep
          batchId={current.batchId} draft={current.card ?? null} accounts={accounts} cards={cards} send={send}
          onAssign={(items, id) => {
            setOpen({ ...current, items });
            setCardId(id);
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
