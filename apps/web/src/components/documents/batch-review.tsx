'use client';

import { useState } from 'react';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';
import { BUTTON_CONTORNO, BUTTON_TEXT } from '../styles';

export interface ItemReview {
  proposalId: string;
  status: 'pending' | 'needs_data';
  summary: string;
  effects: string[];
  missing: { field: string; question: string }[];
  duplicateSuspicions: string[];
  checkedByDefault: boolean;
}

export type ReviewReconciliation =
  | { type: 'without_total' }
  | { type: 'reconciled'; total: string }
  | { type: 'difference'; total: string; sum: string; difference: string; warning: string };

export interface BatchForReview {
  batchId: string;
  /** Absent when the review is resumed: the totals of the reading are not stored. */
  reconciliation?: ReviewReconciliation;
  warnings: string[];
  items: ItemReview[];
}

interface Props {
  batch: BatchForReview;
  onDecide?: (r: { confirmed: number; discarded: number }) => void;
  send?: typeof fetch;
}

const checkedByDefault = (items: ItemReview[]): ReadonlySet<string> => new Set(items.filter((i) => i.checkedByDefault).map((i) => i.proposalId));
const post = (body?: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

/**
 * Batch review: duplicates and incomplete lines start UNCHECKED; the difference from the document total comes from code.
 * One main action records what is checked. Discarding everything can be undone.
 */
export function BatchReview({ batch, onDecide, send = (...a) => fetch(...a) }: Props) {
  const [items, setItems] = useState(batch.items);
  const [checked, setChecked] = useState(() => checkedByDefault(batch.items));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ confirmed: number; discarded: number } | null>(null);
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
    const known = new Set(items.filter((i) => i.duplicateSuspicions.length > 0).map((i) => i.proposalId));
    const flaggedNow = new Set(next.filter((i) => i.duplicateSuspicions.length > 0 && !known.has(i.proposalId)).map((i) => i.proposalId));
    setItems(next);
    setChecked((current) => new Set([...current].filter((id) => !flaggedNow.has(id))));
  }

  async function decide(body: { mode: 'discard' } | { mode: 'selected'; ids: string[]; acknowledged_duplicates: string[] }) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await requestJson<{ confirmed: number; discarded: number; items: ItemReview[] }>(send, `/api/batches/${batch.batchId}/decide`, post(body));
    setBusy(false);
    if (!r.ok) {
      if (r.body.items) reviewAgain(r.body.items);
      return setError(r.body.error?.message ?? 'Não deu para concluir agora.');
    }
    const decided = { confirmed: r.body.confirmed ?? 0, discarded: r.body.discarded ?? 0 };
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

  if (result !== null && result.confirmed > 0) return <p role="status">{result.confirmed} lançamento(s) anotado(s) e {result.discarded} descartado(s).</p>;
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
    const acknowledged = items.filter((i) => checked.has(i.proposalId) && i.duplicateSuspicions.length > 0).map((i) => i.proposalId);
    void decide({ mode: 'selected', ids: [...checked], acknowledged_duplicates: acknowledged });
  }

  const unchecked = items.length - checked.size;
  return (
    <section aria-label="Revisão do documento" className="flex flex-col gap-3">
      {batch.reconciliation?.type === 'reconciled' && <p role="status">A soma das linhas fecha com o total do documento ({batch.reconciliation.total}).</p>}
      {batch.reconciliation?.type === 'difference' && <p role="alert">{batch.reconciliation.warning}</p>}
      {batch.reconciliation?.type === 'without_total' && <p>O documento não trouxe um total para conferir.</p>}
      {batch.warnings.map((a) => <p key={a} className="text-sm text-muted">{a}</p>)}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {items.map((item) => (
          <li key={item.proposalId} className="flex flex-col gap-1 rounded-2xl bg-white p-3">
            <label className="flex min-h-11 items-start gap-2">
              <input type="checkbox" className="mt-0.5 size-5 flex-none accent-plum" checked={checked.has(item.proposalId)} disabled={item.status === 'needs_data'} onChange={() => toggle(item.proposalId)} />
              <span className="font-bold">{item.summary || 'Linha sem resumo'}</span>
            </label>
            {item.duplicateSuspicions.map((s) => <p key={s} className="text-sm">⚠ {s}</p>)}
            {item.missing.map((f) => <p key={f.field} className="text-sm">Falta: {f.question}</p>)}
          </li>
        ))}
      </ul>
      {unchecked > 0 && (
        <p className="m-0 text-sm text-muted">{unchecked === 1 ? '1 linha desmarcada não será anotada.' : `${unchecked} linhas desmarcadas não serão anotadas.`}</p>
      )}
      <Button className="h-12" disabled={busy || checked.size === 0} onClick={recordChecked}>
        {checked.size === 1 ? 'Anotar 1 lançamento' : `Anotar ${checked.size} lançamentos`}
      </Button>
      <button type="button" disabled={busy} onClick={() => void decide({ mode: 'discard' })} className={`${BUTTON_TEXT} mt-3`}>Descartar todos</button>
      {error !== null && <p role="alert">{error}</p>}
    </section>
  );
}
