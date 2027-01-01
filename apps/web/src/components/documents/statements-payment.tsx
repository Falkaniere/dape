'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { StatementToConfirm } from '@/server/use-cases/documents/statements-to-confirm';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';
import { shortBrl } from '../money';
import { fullMonth } from '../months';
import { BUTTON_CONTORNO, CARD, TITLE_SECAO } from '../styles';

const day = (date: string): string => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** Which of the statements just read were already paid. Nothing starts checked: only the user knows. Asked once, for all of them. */
export function StatementsPayment({ batchIds, onDone, send }: { batchIds: readonly string[]; onDone: () => void; send: typeof fetch }) {
  const [statements, setStatements] = useState<StatementToConfirm[] | null>(null);
  const [paid, setPaid] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = batchIds.join(',');
  const started = useRef(false);

  const load = useCallback(async () => {
    setError(null);
    const r = await requestJson<{ statements: StatementToConfirm[] }>(send, `/api/batches/payments?ids=${ids}`);
    if (!r.ok || !r.body.statements) setError(r.body.error?.message ?? 'Não deu para ver quais faturas estão em aberto.');
    else if (r.body.statements.length === 0) onDone();
    else setStatements(r.body.statements);
  }, [ids, onDone, send]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void load();
  }, [load]);

  function toggle(id: string) {
    setPaid((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async function record() {
    setBusy(true);
    setError(null);
    for (const batchId of paid) {
      const r = await requestJson(send, `/api/batches/${batchId}/paid`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ on_due_date: true }) });
      if (!r.ok) {
        setBusy(false);
        return setError(r.body.error?.message ?? 'Não deu para anotar o pagamento agora.');
      }
      // Already recorded: trying again must not ask about it.
      setStatements((current) => (current ?? []).filter((s) => s.batchId !== batchId));
      setPaid((current) => new Set([...current].filter((id) => id !== batchId)));
    }
    onDone();
  }

  if (statements === null) {
    return error === null ? <p role="status" className="m-0">Conferindo os pagamentos…</p> : (
      <div className={CARD}>
        <p role="alert" className="m-0">{error}</p>
        <button type="button" className={BUTTON_CONTORNO} onClick={() => void load()}>Tentar de novo</button>
      </div>
    );
  }
  return (
    <section aria-labelledby="title-statements-paid" className={CARD}>
      <h2 id="title-statements-paid" className={TITLE_SECAO}>Quais destas você já pagou?</h2>
      <p className="m-0 text-[15px] leading-[1.4] text-muted">As que você não marcar ainda vão sair do seu saldo.</p>
      {statements.map((s) => (
        <label key={s.batchId} className="flex min-h-12 items-center gap-3 border-t border-line pt-3">
          <input type="checkbox" className="size-6 flex-none accent-plum" checked={paid.has(s.batchId)} disabled={busy} onChange={() => toggle(s.batchId)} />
          <span className="mr-auto flex flex-col"><strong>{fullMonth(s.referenceMonth)}</strong><span className="text-[15px] text-muted">vencimento {day(s.dueAt)}</span></span>
          <span className="font-bold whitespace-nowrap">{shortBrl(s.amount)}</span>
        </label>
      ))}
      <Button type="button" className="min-h-12" disabled={busy} onClick={() => void record()}>
        {paid.size === 0 ? 'Nenhuma foi paga ainda' : paid.size === 1 ? 'Já paguei esta' : `Já paguei estas ${paid.size}`}
      </Button>
      {error !== null && <p role="alert" className="m-0">{error}</p>}
    </section>
  );
}
