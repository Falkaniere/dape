'use client';

import { useState } from 'react';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';
import { BUTTON_CONTORNO } from '../styles';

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

/** Batch review: duplicates and incomplete lines start UNCHECKED; the difference from the document total comes from code. */
export function BatchReview({ batch, onDecide, send = (...a) => fetch(...a) }: Props) {
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set(batch.items.filter((i) => i.checkedByDefault).map((i) => i.proposalId)));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function toggle(id: string) {
    setChecked((current) => {
      const newItem = new Set(current);
      if (!newItem.delete(id)) newItem.add(id);
      return newItem;
    });
  }

  async function decide(body: { mode: 'all' } | { mode: 'discard' } | { mode: 'selected'; ids: string[] }) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await requestJson<{ confirmed: number; discarded: number }>(send, `/api/batches/${batch.batchId}/decide`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    setBusy(false);
    if (r.ok) {
      const [c, d] = [r.body.confirmed ?? 0, r.body.discarded ?? 0];
      setResult(`${c} lançamento(s) anotado(s) e ${d} descartado(s).`);
      onDecide?.({ confirmed: c, discarded: d });
    } else setError(r.body.error?.message ?? 'Não deu para concluir agora.');
  }

  if (result !== null) return <p role="status">{result}</p>;

  return (
    <section aria-label="Revisão do documento" className="flex flex-col gap-3">
      {batch.reconciliation?.type === 'reconciled' && <p role="status">A soma das linhas fecha com o total do documento ({batch.reconciliation.total}).</p>}
      {batch.reconciliation?.type === 'difference' && <p role="alert">{batch.reconciliation.warning}</p>}
      {batch.reconciliation?.type === 'without_total' && <p>O documento não trouxe um total para conferir.</p>}
      {batch.warnings.map((a) => <p key={a} className="text-sm text-muted">{a}</p>)}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {batch.items.map((item) => (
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
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={() => void decide({ mode: 'all' })}>Confirmar todas</Button>
        <Button type="button" disabled={busy || checked.size === 0} onClick={() => void decide({ mode: 'selected', ids: [...checked] })}>Confirmar selecionadas</Button>
        <button type="button" disabled={busy} onClick={() => void decide({ mode: 'discard' })} className={BUTTON_CONTORNO}>Descartar</button>
      </div>
      {error !== null && <p role="alert">{error}</p>}
    </section>
  );
}
