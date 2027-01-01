'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';
import type { ItemReview } from '../documents/batch-review';
import { BUTTON_CONTORNO, CARD, TITLE_SECAO } from '../styles';
import { FormError, FormField, SelectField } from './form-field';
import { useRegistration } from './use-registration';

export interface NamedRecord {
  id: string;
  name: string;
}
export interface CardDraft {
  name: string;
  closingDay: number | null;
  dueDay: number | null;
}

interface Props {
  batchId: string;
  draft: CardDraft | null;
  accounts: NamedRecord[];
  cards: NamedRecord[];
  onAssign: (items: ItemReview[], card: NamedRecord) => void;
  send: typeof fetch;
}

/** Which card is this statement from: one already registered, or a new one filled with what the statement says. */
export function StatementCardStep({ batchId, draft, accounts, cards, onAssign, send }: Props) {
  const { register, sending, error, setError } = useRegistration(send);
  const [name, setName] = useState(draft?.name ?? '');
  const [closingDay, setClosingDay] = useState(String(draft?.closingDay ?? ''));
  const [dueDay, setDueDay] = useState(String(draft?.dueDay ?? ''));
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');

  /** A card already saved is not saved again when only the assignment failed. */
  const saved = useRef<NamedRecord | null>(null);
  const [assigning, setAssigning] = useState(false);
  const busy = sending || assigning;

  async function assign(card: NamedRecord) {
    setAssigning(true);
    setError(null);
    const r = await requestJson<{ items: ItemReview[] }>(send, `/api/batches/${batchId}/payment-method`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payment_method_id: card.id }) });
    setAssigning(false);
    if (r.ok && r.body.items) onAssign(r.body.items, card);
    else setError(r.body.error?.message ?? 'Não deu para usar esse cartão agora.');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saved.current !== null) return assign(saved.current);
    const r = await register('/api/registry/cards', { name, closing_day: Number(closingDay), due_day: Number(dueDay), payment_account_id: accountId });
    if (!r.ok) return;
    saved.current = { id: r.id, name };
    await assign(saved.current);
  }

  return (
    <section aria-labelledby="title-statement-card" className={CARD}>
      <h2 id="title-statement-card" className={TITLE_SECAO}>De qual cartão é essa fatura?</h2>
      {cards.map((c) => <button key={c.id} type="button" className={BUTTON_CONTORNO} disabled={busy} onClick={() => void assign(c)}>Usar {c.name}</button>)}
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3">
        <FormField id="card-name" label="Nome do cartão" value={name} onChange={(e) => setName(e.target.value)} />
        <FormField id="card-closing-day" label="Dia que a fatura fecha" type="number" min={1} max={31} value={closingDay} onChange={(e) => setClosingDay(e.target.value)} />
        <FormField id="card-due-day" label="Dia que a fatura vence" type="number" min={1} max={31} value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
        <SelectField id="card-account" label="Paga pela conta" value={accountId} onChange={setAccountId}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </SelectField>
        <Button type="submit" className="h-12" disabled={busy}>Salvar cartão</Button>
        <FormError message={error} />
      </form>
    </section>
  );
}
