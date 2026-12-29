'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import type { FirstRunAccount } from '@/server/use-cases/first-run/get-first-run';
import { Button } from '../button';
import { FormError, FormField, SelectField } from './form-field';
import { payersOf } from './payers';
import { useRegistration } from './use-registration';

const SUGGESTED_NAME = 'Cartão principal';

interface Props {
  accounts: FirstRunAccount[];
  /** Without a name, the first card gets the suggested one. */
  suggestName?: boolean;
  action: string;
  onSaved: () => void;
  send: typeof fetch;
}

/** Name, closing day and due day. Which account pays is only asked when there is more than one. */
export function CardForm({ accounts, suggestName = true, action, onSaved, send }: Props) {
  const [saved, setSaved] = useState(0); // remounts the form, empty, after each save
  const { register, sending, error } = useRegistration(send);
  const payers = payersOf(accounts);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    const f = new FormData(e.currentTarget);
    const text = (name: string) => String(f.get(name) ?? '').trim();
    const r = await register('/api/registry/cards', {
      name: text('card-name') || SUGGESTED_NAME, closing_day: Number(text('card-closing-day')), due_day: Number(text('card-due-day')),
      payment_account_id: text('card-account') || payers[0]?.id,
    });
    if (!r.ok) return;
    setSaved((n) => n + 1);
    onSaved();
  }

  return (
    <form key={saved} onSubmit={(e) => void save(e)} aria-label="Seu cartão" className="flex flex-1 flex-col gap-4">
      <FormField id="card-name" label="Nome do cartão" {...(suggestName && { placeholder: SUGGESTED_NAME })} maxLength={80} required={!suggestName} />
      <div className="grid grid-cols-2 gap-3">
        <FormField id="card-closing-day" label="Fecha no dia" type="number" inputMode="numeric" min={1} max={31} />
        <FormField id="card-due-day" label="Vence no dia" type="number" inputMode="numeric" min={1} max={31} />
      </div>
      {payers.length > 1 && (
        <SelectField id="card-account" label="Paga pela conta">
          {payers.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </SelectField>
      )}
      <FormError message={error} />
      <Button type="submit" className="mt-auto min-h-13 text-[17px]" disabled={sending}>{action}</Button>
    </form>
  );
}
