'use client';

import { useState } from 'react';
import type { RecordedItem } from '@/server/use-cases/first-run/get-first-run';
import { FormError } from './form-field';
import { useRegistration } from './use-registration';

interface Props {
  items: RecordedItem[];
  onChange: () => void;
  send: typeof fetch;
}

/** What is already saved in the step, each with "Remover" (archives or undoes; nothing is deleted). */
export function RecordedList({ items, onChange, send }: Props) {
  const { register, sending, error } = useRegistration(send);
  const [asking, setAsking] = useState<string | null>(null);
  if (items.length === 0) return null;

  async function remove(item: RecordedItem) {
    const r = item.removal === 'transaction'
      ? await register(`/api/transactions/${item.id}/undo`, {})
      : await register('/api/registry/archive', { type: item.removal, id: item.id });
    if (r.ok) onChange();
  }

  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-white px-4 py-2">
      <ul aria-label="Já salvo" className="m-0 list-none p-0">
        {items.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 border-t border-line-light py-2 first:border-t-0">
            <span className="min-w-0 break-words"><strong>{item.label}</strong><br />{item.detail}</span>
            {item.removal !== null && <button
              type="button" disabled={sending} onClick={() => (asking === item.id ? void remove(item) : setAsking(item.id))}
              aria-label={`${asking === item.id ? 'Confirmar remoção de' : 'Remover'} ${item.label}`}
              className="min-h-11 border-0 bg-transparent px-1 text-plum underline underline-offset-[3px]"
            >
              {asking === item.id ? 'Confirmar remoção' : 'Remover'}
            </button>}
          </li>
        ))}
      </ul>
      <FormError message={error} />
    </div>
  );
}
