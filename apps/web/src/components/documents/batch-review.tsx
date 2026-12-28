'use client';

import { useRef, useState } from 'react';
import { cents, checkDocument, formatBrl } from '@dape/core';
import type { Cents } from '@dape/core';
import type { ItemBatch } from '@/server/use-cases/documents/batch-items';
import type { BatchView } from '@/server/use-cases/documents/batch-view';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';
import { BUTTON_CONTORNO, BUTTON_TEXT } from '../styles';
import { ReviewLine } from './review-line';
import { ReviewTotals } from './review-totals';
import { linesInWords, reviewTitle, visibleItems } from './review-wording';

export type ItemReview = ItemBatch;
export type BatchForReview = BatchView;

export interface ReviewResult {
  confirmed: number;
  discarded: number;
  /** Kept as pending: what the document has and nothing explains. */
  discrepancy: Cents | null;
}

interface Props {
  batch: BatchForReview;
  onDecide?: (r: ReviewResult) => void;
  send?: typeof fetch;
}

const checkedByDefault = (items: ItemReview[]): ReadonlySet<string> => new Set(items.filter((i) => i.checkedByDefault).map((i) => i.proposalId));
const post = (body?: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

/**
 * Batch review (docs/redesign/screens/08-document-review.png): duplicates and incomplete lines start UNCHECKED. What does
 * not match the document total is kept as pending, never adjusted. Discarding everything can be undone.
 */
export function BatchReview({ batch, onDecide, send = (...a) => fetch(...a) }: Props) {
  const [items, setItems] = useState(batch.items);
  const [checked, setChecked] = useState(() => checkedByDefault(batch.items));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ReviewResult | null>(null);
  const [showAll, setShowAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const [error, setError] = useState<string | null>(null);

  function toggle(id: string) {
    setChecked((current) => {
      const newItem = new Set(current);
      if (!newItem.delete(id)) newItem.add(id);
      return newItem;
    });
  }

  /** Lines flagged only now are unchecked; every other choice stays as it was. */
  function reviewAgain(next: ItemReview[]) {
    const known = new Set(items.filter((i) => i.duplicate !== null).map((i) => i.proposalId));
    const flaggedNow = new Set(next.filter((i) => i.duplicate !== null && !known.has(i.proposalId)).map((i) => i.proposalId));
    setItems(next);
    setChecked((current) => new Set([...current].filter((id) => !flaggedNow.has(id))));
  }

  async function decide(body: { mode: 'discard' } | { mode: 'selected'; ids: string[]; acknowledged_duplicates: string[] }) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await requestJson<ReviewResult & { items: ItemReview[] }>(send, `/api/batches/${batch.batchId}/decide`, post(body));
    setBusy(false);
    if (!r.ok) {
      if (r.body.items) reviewAgain(r.body.items);
      return setError(r.body.error?.message ?? 'Não deu para concluir agora.');
    }
    const decided = { confirmed: r.body.confirmed ?? 0, discarded: r.body.discarded ?? 0, discrepancy: r.body.discrepancy ?? null };
    setResult(decided);
    onDecide?.(decided);
  }

  async function undoDiscard() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await requestJson<{ items: ItemReview[] }>(send, `/api/batches/${batch.batchId}/reopen`, post());
    setBusy(false);
    if (!r.ok || !r.body.items) return setError(r.body.error?.message ?? 'Não deu para desfazer agora.');
    setItems(r.body.items);
    setChecked(checkedByDefault(r.body.items));
    setResult(null);
  }

  if (result !== null && result.confirmed > 0) {
    const { confirmed, discarded, discrepancy } = result;
    return (
      <p role="status" className="m-0 text-base leading-[1.5]">
        {linesInWords(confirmed)} {confirmed === 1 ? 'anotado' : 'anotados'}{discarded > 0 && ` e ${discarded} ${discarded === 1 ? 'linha' : 'linhas'} fora`}.
        {discrepancy !== null && <> Ficou uma pendência de {formatBrl(cents(Math.abs(discrepancy)))}, que aparece em Gastos até ser resolvida.</>}
      </p>
    );
  }
  if (result !== null) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="m-0">Nenhum lançamento foi anotado.</p>
        <button type="button" disabled={busy} onClick={() => void undoDiscard()} className={BUTTON_CONTORNO}>Desfazer</button>
        {error !== null && <p role="alert" className="m-0">{error}</p>}
      </div>
    );
  }

  function recordChecked() {
    const acknowledged = items.filter((i) => checked.has(i.proposalId) && i.duplicate !== null).map((i) => i.proposalId);
    void decide({ mode: 'selected', ids: [...checked], acknowledged_duplicates: acknowledged });
  }

  function checkNow() {
    setShowAll(true);
    list.current?.focus();
    list.current?.scrollIntoView?.({ block: 'start' });
  }

  const statusOf = (i: ItemReview) => (checked.has(i.proposalId) ? 'checked' : i.duplicate?.type === 'recorded' ? 'recorded' : 'left_out');
  const lines = items.map((i) => ({ amount: i.amount, status: statusOf(i) } as const));
  const check = checkDocument({ total: batch.documentTotal, carried: batch.carried, lines });
  const leftOut = cents(lines.reduce((t, l) => (l.status === 'left_out' ? t + (l.amount ?? 0) : t), 0));
  const pending = check.difference !== null && check.difference !== 0;
  const visible = showAll ? items : visibleItems(items);
  const hidden = items.length - visible.length;
  const unchecked = items.length - checked.size;
  return (
    <section aria-labelledby="title-review" className="flex flex-col">
      <h2 id="title-review" className="m-0 pb-2.5 font-heading text-[28px] leading-[1.1] font-bold text-balance">{reviewTitle({ ...batch, items })}</h2>
      <p className="m-0 pb-4 text-base leading-[1.4] text-muted">Desmarque o que estiver repetido ou não for seu.</p>
      {batch.warnings.map((w) => <p key={w} className="m-0 mb-3 rounded-xl bg-sky-2 px-3.5 py-2.5 text-[15px] leading-[1.4]">{w}</p>)}
      <ul ref={list} tabIndex={-1} aria-label="Linhas do documento" className="m-0 list-none scroll-mt-16 p-0">
        {visible.map((item) => <ReviewLine key={item.proposalId} item={item} checked={checked.has(item.proposalId)} onToggle={() => toggle(item.proposalId)} />)}
      </ul>
      {hidden > 0 && (
        <button type="button" className={`${BUTTON_CONTORNO} mt-2 min-h-12 bg-white`} onClick={() => setShowAll(true)}>
          {hidden === 1 ? 'Mostrar a outra linha' : `Mostrar as outras ${hidden} linhas`}
        </button>
      )}
      <div className="flex flex-col gap-3 pt-6">
        <ReviewTotals batch={batch} check={check} leftOut={leftOut} />
        {pending ? (
          <>
            <div className="flex gap-2.5">
              <button type="button" className={`${BUTTON_CONTORNO} min-h-12 flex-1 bg-white !px-2 disabled:opacity-50`} disabled={busy || checked.size === 0} onClick={recordChecked}>Deixar pendente</button>
              <Button className="min-h-12 flex-1 px-2" disabled={busy} onClick={checkNow}>Conferir agora</Button>
            </div>
            <p className="m-0 text-[15px] leading-[1.4] text-muted">
              {checked.size === 0 ? 'Marque ao menos uma linha para anotar.' : `“Deixar pendente” anota ${linesInWords(checked.size)}. A pendência aparece em Gastos até ser resolvida.`}
            </p>
          </>
        ) : (
          <>
            {unchecked > 0 && (
              <p className="m-0 text-[15px] text-muted">{unchecked === 1 ? '1 linha desmarcada não será anotada.' : `${unchecked} linhas desmarcadas não serão anotadas.`}</p>
            )}
            <Button className="min-h-12" disabled={busy || checked.size === 0} onClick={recordChecked}>Anotar {linesInWords(checked.size)}</Button>
          </>
        )}
        <button type="button" disabled={busy} onClick={() => void decide({ mode: 'discard' })} className={BUTTON_TEXT}>Descartar todos</button>
        {error !== null && <p role="alert" className="m-0 rounded-xl bg-white px-4 py-3">{error}</p>}
      </div>
    </section>
  );
}
