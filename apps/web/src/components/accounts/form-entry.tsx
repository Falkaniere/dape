'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '../button';
import { BUTTON_TEXT, Field, Label, TITLE_SECTION } from '../styles';

export interface MethodOption {
  id: string;
  name: string;
  type: 'account' | 'card';
}

interface Props {
  methods: MethodOption[];
  toChange?: () => void;
  send?: typeof fetch;
  /** Original chat text, when the AI failed: fills in "O que foi". */
  descriptionInitial?: string;
}

interface Created {
  entryId: string;
  summary: string;
  effects: string[];
}

/**
 * Manual form: same input as the AI (`InputEntry`), sent to POST /api/entries, which creates the proposal
 * and then confirms it. The `idempotency_key` stays stable per attempt: a double click creates only 1 entry.
 */
export function FormEntry({ methods, toChange, send = (...a) => fetch(...a), descriptionInitial = '' }: Props) {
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
    const r = await send('/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotency_key: key.current, confirm_anyway: confirmAnyway, type: text('type'), value_text: String(f.get('value') ?? ''),
        description: String(f.get('description') ?? ''), date_text: text('date'), method_id: text('method'), destination_id: null, installments_text: text('installments'),
        interest_text: text('interest'), category: null, reverses_entry_id: null, link_id: null, counterparty_nickname: null,
      }),
    });
    const body = (await r.json()) as {
      entry_id?: string; summary?: string; effects?: string[]; error?: { message: string }; suspicious?: string[];
    };
    setSending(false);
    if (r.status === 201 || r.status === 200) {
      setCreated({ entryId: body.entry_id ?? '', summary: body.summary ?? '', effects: body.effects ?? [] });
      setUndone(false);
      key.current = crypto.randomUUID();
      toChange?.();
    } else if (r.status === 409 && body.suspicious) setDuplicate(body.suspicious);
    else setError(body.error?.message ?? 'Não deu para salvar agora.');
  }

  async function undo() {
    if (!created) return;
    const r = await send(`/api/entries/${created.entryId}/undo`, { method: 'POST' });
    if (r.ok) {
      setUndone(true);
      toChange?.();
    } else setError('Não deu para desfazer agora.');
  }

  return (
    <section aria-labelledby="title-entry" className="flex flex-col gap-3">
      <h2 id="title-entry" className={TITLE_SECTION}>Lançar um gasto ou uma entrada</h2>
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-2">
        <label htmlFor="type" className={Label}>Tipo</label>
        <select id="type" className={Field} name="type" defaultValue="expense">
          <option value="expense">Gasto</option>
          <option value="revenue">Entrada</option>
        </select>
        <label htmlFor="value" className={Label}>Valor</label>
        <input id="value" className={Field} name="value" inputMode="decimal" placeholder="84,90" required />
        <label htmlFor="description" className={Label}>O que foi</label>
        <input id="description" className={Field} name="description" defaultValue={descriptionInitial} required />
        <label htmlFor="method" className={Label}>Conta ou cartão</label>
        <select id="method" className={Field} name="method" defaultValue="">
          <option value="" disabled>Escolha…</option>
          {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <label htmlFor="date" className={Label}>Quando (opcional)</label>
        <input id="date" className={Field} name="date" placeholder="hoje, ontem ou 28/12" />
        <label htmlFor="installments" className={Label}>Parcelas (opcional)</label>
        <input id="installments" className={Field} name="installments" placeholder="10x" />
        <label htmlFor="interest" className={Label}>Juros (opcional)</label>
        <input id="interest" className={Field} name="interest" placeholder="2% ao mês" />
        <Button type="submit" className="mt-2 h-[52px] text-lg" disabled={sending}>Salvar</Button>
        {duplicate && (
          <div role="alert" className="flex flex-col gap-2 rounded-xl bg-sky px-4 py-3">
            <p className="m-0">Parece que isso já foi lançado: {duplicate.join(' ')}</p>
            <Button type="button" onClick={(ev) => void save({ preventDefault: () => undefined, currentTarget: ev.currentTarget.form } as unknown as FormEvent<HTMLFormElement>, true)}>
              Lançar mesmo assim
            </Button>
          </div>
        )}
        {error !== null && <p role="alert" className="rounded-xl bg-sky px-4 py-3">{error}</p>}
      </form>
      {created && !undone && (
        <div role="status" className="flex flex-col gap-1 rounded-2xl bg-sky p-4">
          <p className="m-0 font-bold">Salvei: {created.summary}</p>
          {created.effects.map((ef) => <p key={ef} className="m-0 text-[15px] text-text-2">{ef}</p>)}
          <button type="button" onClick={() => void undo()} className={BUTTON_TEXT}>Desfazer</button>
        </div>
      )}
      {undone && <p role="status" className="text-text-2">Desfeito. Nada foi apagado: o lançamento só saiu das contas.</p>}
    </section>
  );
}
