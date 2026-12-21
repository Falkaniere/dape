'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '../button';
import { Field, Label } from '../styles';

type RegistryType = 'accounts' | 'cards' | 'commitments';

interface Field {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'select';
  options?: { value: string; label: string }[];
  placeholder?: string;
}

const Fields: Record<RegistryType, { title: string; button: string; fields: Field[] }> = {
  accounts: {
    title: 'Nova conta', button: 'Salvar conta',
    fields: [
      { name: 'name', label: 'Nome da conta' },
      { name: 'type', label: 'Tipo', type: 'select', options: [
        { value: 'checking', label: 'Conta corrente' }, { value: 'savings', label: 'Poupança' }, { value: 'money', label: 'Dinheiro' },
        { value: 'reserve', label: 'Reserva' },
      ] },
    ],
  },
  cards: {
    title: 'Novo cartão', button: 'Salvar cartão',
    fields: [
      { name: 'name', label: 'Nome do cartão' },
      { name: 'day_closing', label: 'Dia que a fatura fecha', type: 'number' },
      { name: 'day_due_date', label: 'Dia que a fatura vence', type: 'number' },
      { name: 'account_payment_id', label: 'Paga pela conta', type: 'select' },
    ],
  },
  commitments: {
    title: 'Nova conta a pagar', button: 'Salvar conta a pagar',
    fields: [
      { name: 'description', label: 'O que é' },
      { name: 'value_text', label: 'Valor', placeholder: '310' },
      { name: 'recurrence', label: 'Quando se repete', type: 'select', options: [
        { value: 'monthly', label: 'Todo mês' }, { value: 'yearly', label: 'Todo ano' }, { value: 'unique', label: 'Só uma vez' },
      ] },
      { name: 'day_due_date', label: 'Dia do vencimento', type: 'number' },
      { name: 'month_due_date', label: 'Mês (só se for anual, de 1 a 12)', type: 'number' },
    ],
  },
};

interface Props {
  type: RegistryType;
  accounts?: { id: string; name: string }[];
  toChange?: () => void;
  send?: typeof fetch;
}

export function FormRegistry({ type, accounts = [], toChange, send = (...a) => fetch(...a) }: Props) {
  const key = useRef(crypto.randomUUID());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const def = Fields[type];

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    const f = new FormData(e.currentTarget);
    const body: Record<string, unknown> = { idempotency_key: key.current };
    for (const c of def.fields) {
      const v = String(f.get(c.name) ?? '').trim();
      if (v === '') continue;
      body[c.name] = c.type === 'number' ? Number(v) : v;
    }
    setSending(true);
    setError(null);
    setOk(false);
    const r = await send(`/api/registries/${type}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const response = (await r.json()) as { error?: { message: string } };
    setSending(false);
    if (r.ok) {
      setOk(true);
      key.current = crypto.randomUUID();
      (e.target as HTMLFormElement).reset?.();
      toChange?.();
    } else setError(response.error?.message ?? 'Não deu para salvar agora.');
  }

  return (
    <form onSubmit={(e) => void save(e)} className="flex flex-col gap-2 rounded-2xl bg-white p-4" aria-label={def.title}>
      <h3 className="m-0 font-title text-lg font-bold">{def.title}</h3>
      {def.fields.map((c) => {
        const id = `${type}-${c.name}`;
        const options = c.name === 'account_payment_id' ? accounts.map((x) => ({ value: x.id, label: x.name })) : c.options;
        return (
          <div key={c.name} className="flex flex-col gap-1">
            <label htmlFor={id} className={Label}>{c.label}</label>
            {c.type === 'select' ? (
              <select id={id} className={Field} name={c.name} defaultValue={options?.[0]?.value ?? ''}>
                {options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : (
              <input id={id} className={Field} name={c.name} inputMode={c.type === 'number' ? 'numeric' : 'text'} placeholder={c.placeholder} />
            )}
          </div>
        );
      })}
      <Button type="submit" className="mt-2 h-12" disabled={sending}>{def.button}</Button>
      {ok && <p role="status" className="text-green font-bold">Salvo.</p>}
      {error !== null && <p role="alert" className="rounded-xl bg-sky px-4 py-3">{error}</p>}
    </form>
  );
}
