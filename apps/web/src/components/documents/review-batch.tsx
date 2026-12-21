'use client';

import { useState } from 'react';
import { Button } from '../button';
import { BUTTON_OUTLINE } from '../styles';

export interface ReviewItem {
  proposalId: string;
  status: 'pending' | 'data_needs';
  summary: string;
  effects: string[];
  missing: { field: string; question: string }[];
  suspiciousDuplicate: string[];
  markedByDefault: boolean;
}

export type ReviewReconciliation =
  | { type: 'without_total' }
  | { type: 'reconciled'; total: string }
  | { type: 'difference'; total: string; sum: string; difference: string; notice: string };

export interface BatchForReview {
  batchId: string;
  reconciliation: ReviewReconciliation;
  notices: string[];
  items: ReviewItem[];
}

interface Props {
  batch: BatchForReview;
  toDecide?: (r: { confirmed: number; discarded: number }) => void;
  send?: typeof fetch;
}

/** Batch review: duplicates and incomplete lines start UNCHECKED; the difference from the document total comes from the code. */
export function ReviewBatch({ batch, toDecide, send = (...a) => fetch(...a) }: Props) {
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set(batch.items.filter((i) => i.markedByDefault).map((i) => i.proposalId)));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function toggle(id: string) {
    setMarked((current) => {
      const newValue = new Set(current);
      if (!newValue.delete(id)) newValue.add(id);
      return newValue;
    });
  }

  async function decide(body: { mode: 'all' } | { mode: 'discard' } | { mode: 'selected'; ids: string[] }) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await send(`/api/batches/${batch.batchId}/decide`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = (await r.json()) as { confirmed?: number; discarded?: number; error?: { message: string } };
    setBusy(false);
    if (r.ok) {
      const [c, d] = [json.confirmed ?? 0, json.discarded ?? 0];
      setResult(`${c} lançamento(s) anotado(s) e ${d} descartado(s).`);
      toDecide?.({ confirmed: c, discarded: d });
    } else setError(json.error?.message ?? 'Não deu para concluir agora.');
  }

  if (result !== null) return <p role="status">{result}</p>;

  return (
    <section aria-label="Revisão do documento" className="flex flex-col gap-3">
      {batch.reconciliation.type === 'reconciled' && <p role="status">A soma das linhas fecha com o total do documento ({batch.reconciliation.total}).</p>}
      {batch.reconciliation.type === 'difference' && <p role="alert">{batch.reconciliation.notice}</p>}
      {batch.reconciliation.type === 'without_total' && <p>O documento não trouxe um total para conferir.</p>}
      {batch.notices.map((a) => <p key={a} className="text-sm text-text-2">{a}</p>)}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {batch.items.map((item) => (
          <li key={item.proposalId} className="flex flex-col gap-1 rounded-2xl bg-white p-3">
            <label className="flex min-h-11 items-start gap-2">
              <input type="checkbox" className="mt-0.5 size-5 flex-none accent-plum" checked={marked.has(item.proposalId)} disabled={item.status === 'data_needs'} onChange={() => toggle(item.proposalId)} />
              <span className="font-bold">{item.summary || 'Linha sem resumo'}</span>
            </label>
            {item.suspiciousDuplicate.map((s) => <p key={s} className="text-sm">⚠ {s}</p>)}
            {item.missing.map((f) => <p key={f.field} className="text-sm">Falta: {f.question}</p>)}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={() => void decide({ mode: 'all' })}>Confirmar todas</Button>
        <Button type="button" disabled={busy || marked.size === 0} onClick={() => void decide({ mode: 'selected', ids: [...marked] })}>Confirmar selecionadas</Button>
        <button type="button" disabled={busy} onClick={() => void decide({ mode: 'discard' })} className={BUTTON_OUTLINE}>Descartar</button>
      </div>
      {error !== null && <p role="alert">{error}</p>}
    </section>
  );
}
