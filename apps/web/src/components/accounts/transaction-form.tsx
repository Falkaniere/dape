'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '../button';

export interface PaymentMethodOption {
  id: string;
  name: string;
  type: 'account' | 'card';
}

interface Props {
  paymentMethods: PaymentMethodOption[];
  onChange?: () => void;
  send?: typeof fetch;
  /** Original chat text, when the AI failed: fills in "O que foi". */
  initialDescription?: string;
}

interface Created {
  transactionId: string;
  summary: string;
  effects: string[];
}

/**
 * Manual form: same input as the AI (`TransactionInput`), sent to POST /api/transactions, which creates the proposal
 * and then confirms it. The `idempotency_key` stays stable per attempt: a double click creates only 1 transaction.
 */
export function TransactionForm({ paymentMethods, onChange, send = (...a) => fetch(...a), initialDescription = '' }: Props) {
  const key = useRef(crypto.randomUUID());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<string[] | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [undone, setUndone] = useState(false);

  async function save(e: FormEvent<HTMLFormElement>, confirmAnyway = false) {
    e.preventDefault();
    if (sending) return;
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim() || null;
    setSending(true);
    setError(null);
    setDuplicate(null);
    const r = await send('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotency_key: key.current, confirm_anyway: confirmAnyway, type: text('type'), amount_text: String(f.get('amount') ?? ''),
        description: String(f.get('description') ?? ''), date_text: text('date'), payment_method_id: text('paymentMethod'), destination_id: null, installments_text: text('installments'),
        interest_text: text('interest'), category: null, reversed_transaction_id: null, link_id: null, nickname_counterpart: null,
      }),
    });
    const body = (await r.json()) as {
      transaction_id?: string; summary?: string; effects?: string[]; error?: { message: string }; suspicions?: string[];
    };
    setSending(false);
    if (r.status === 201 || r.status === 200) {
      setCreated({ transactionId: body.transaction_id ?? '', summary: body.summary ?? '', effects: body.effects ?? [] });
      setUndone(false);
      key.current = crypto.randomUUID();
      onChange?.();
    } else if (r.status === 409 && body.suspicions) setDuplicate(body.suspicions);
    else setError(body.error?.message ?? 'Não deu para salvar agora.');
  }

  async function undo() {
    if (!created) return;
    const r = await send(`/api/transactions/${created.transactionId}/undo`, { method: 'POST' });
    if (r.ok) {
      setUndone(true);
      onChange?.();
    } else setError('Não deu para desfazer agora.');
  }

  return (
    <section aria-labelledby="title-transaction" className="flex flex-col gap-3">
      <h2 id="title-transaction" className="font-titulo text-xl font-bold">Lançar um gasto ou uma entrada</h2>
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-3">
        <label htmlFor="type">Tipo</label>
        <select id="type" name="type" defaultValue="expense">
          <option value="expense">Gasto</option>
          <option value="income">Entrada</option>
        </select>
        <label htmlFor="amount">Valor</label>
        <input id="amount" name="amount" inputMode="decimal" placeholder="84,90" required />
        <label htmlFor="description">O que foi</label>
        <input id="description" name="description" defaultValue={initialDescription} required />
        <label htmlFor="paymentMethod">Conta ou cartão</label>
        <select id="paymentMethod" name="paymentMethod" defaultValue="">
          <option value="" disabled>Escolha…</option>
          {paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <label htmlFor="date">Quando (opcional)</label>
        <input id="date" name="date" placeholder="hoje, ontem ou 28/12" />
        <label htmlFor="installments">Parcelas (opcional)</label>
        <input id="installments" name="installments" placeholder="10x" />
        <label htmlFor="interest">Juros (opcional)</label>
        <input id="interest" name="interest" placeholder="2% ao mês" />
        <Button type="submit" disabled={sending}>Salvar</Button>
        {duplicate && (
          <div role="alert">
            <p>Parece que isso já foi lançado: {duplicate.join(' ')}</p>
            <Button type="button" onClick={(ev) => void save({ preventDefault: () => undefined, currentTarget: ev.currentTarget.form } as unknown as FormEvent<HTMLFormElement>, true)}>
              Lançar mesmo assim
            </Button>
          </div>
        )}
        {error !== null && <p role="alert">{error}</p>}
      </form>
      {created && !undone && (
        <div role="status" className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="font-bold">Salvei: {created.summary}</p>
          {created.effects.map((ef) => <p key={ef} className="text-sm text-[var(--cor-texto-2)]">{ef}</p>)}
          <Button type="button" onClick={() => void undo()}>Desfazer</Button>
        </div>
      )}
      {undone && <p role="status">Desfeito. Nada foi apagado: o lançamento só saiu das contas.</p>}
    </section>
  );
}
