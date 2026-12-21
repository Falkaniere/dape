'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import type { FirstRunAccount } from '@/server/use-cases/first-run/get-first-run';
import { Button } from '../button';
import { CARD } from '../styles';
import { FormError, FormField, SelectField } from './form-field';
import { useRegistration } from './use-registration';

type IncomeKind = 'fixed' | 'variable' | 'none';

interface Props {
  accounts: FirstRunAccount[];
  onChange: () => void;
  send: typeof fetch;
}

/** Income needs an account to land in, so the first income also creates the first account. */
export function IncomeStep({ accounts, onChange, send }: Props) {
  const [chosen, setKind] = useState<IncomeKind>('fixed');
  const [saved, setSaved] = useState(0); // remounts the form, empty, after each save
  const { register, sending, error } = useRegistration(send);
  const firstAccount = accounts.length === 0;
  const kind = !firstAccount && chosen === 'none' ? 'fixed' : chosen;

  async function resolveAccount(f: FormData): Promise<string | null> {
    if (!firstAccount) return String(f.get('income-account'));
    const r = await register('/api/registry/accounts', { name: String(f.get('account-name')).trim(), type: 'checking' });
    return r.ok ? r.id : null;
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    const f = new FormData(e.currentTarget);
    const accountId = await resolveAccount(f);
    if (accountId === null) return;
    if (kind !== 'none') {
      const amount = String(f.get('income-amount'));
      const values = kind === 'fixed' ? { amount_text: amount, day: Number(f.get('income-day')) } : { floor_text: amount };
      const r = await register('/api/registry/incomes', { type: kind, account_id: accountId, ...values });
      if (r.ok) setSaved((n) => n + 1);
    }
    onChange();
  }

  return (
    <form key={saved} onSubmit={(e) => void save(e)} aria-label="Sua renda" className={CARD}>
      <SelectField id="income-kind" label="Como você recebe" value={kind} onChange={(v) => setKind(v as IncomeKind)}>
        <option value="fixed">Todo mês, o mesmo valor</option>
        <option value="variable">Todo mês, mas o valor varia</option>
        {firstAccount && <option value="none">Não tenho renda agora</option>}
      </SelectField>
      {kind === 'fixed' && (
        <>
          <FormField key="fixed" id="income-amount" label="Quanto cai na conta" inputMode="decimal" placeholder="5.200" />
          <FormField id="income-day" label="Em que dia do mês" type="number" inputMode="numeric" min={1} max={31} placeholder="5" />
        </>
      )}
      {kind === 'variable' && (
        <FormField
          key="variable" id="income-amount" label="Quanto você recebe no pior mês" inputMode="decimal" placeholder="1.800"
          hint="O mapa só conta com esse mínimo. O que vier a mais é lucro."
        />
      )}
      {firstAccount ? (
        <FormField id="account-name" label="Em qual conta fica seu dinheiro" defaultValue="Conta principal" maxLength={80} />
      ) : (
        <SelectField id="income-account" label="Em qual conta cai">
          {accounts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </SelectField>
      )}
      <Button type="submit" className="mt-1 h-12" disabled={sending}>{kind === 'none' ? 'Salvar conta' : 'Salvar renda'}</Button>
      <FormError message={error} />
    </form>
  );
}
