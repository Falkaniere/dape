'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import type { FirstRunAccount } from '@/server/use-cases/first-run/get-first-run';
import { Button } from '../button';
import { CARD } from '../styles';
import { growingDebtInput, installmentPlanInput } from './debt-input';
import type { DebtInput, GrowingDebtType } from './debt-input';
import { FormError, FormField, SelectField } from './form-field';
import { useRegistration } from './use-registration';

type DebtKind = 'installments' | GrowingDebtType;

interface Props {
  accounts: FirstRunAccount[];
  today: string;
  onChange: () => void;
  send: typeof fetch;
}

function readForm(kind: DebtKind, f: FormData): DebtInput {
  const text = (name: string) => String(f.get(name) ?? '').trim();
  if (kind === 'installments') {
    return installmentPlanInput({
      description: text('debt-name'), amount: text('debt-installment'), remaining: text('debt-remaining'),
      nextDue: text('debt-next-due'), accountId: text('debt-account'),
    });
  }
  return growingDebtInput({ type: kind, creditor: text('debt-name'), balance: text('debt-balance'), rate: text('debt-rate'), payment: text('debt-payment') });
}

export function DebtsStep({ accounts, today, onChange, send }: Props) {
  const [kind, setKind] = useState<DebtKind>('installments');
  const [saved, setSaved] = useState(0); // remounts the form, empty, after each save
  const { register, sending, error, setError } = useRegistration(send);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    const input = readForm(kind, new FormData(e.currentTarget));
    if (!input.ok) return setError(input.message);
    const r = await register(input.url, input.body);
    if (!r.ok) return;
    setSaved((n) => n + 1);
    onChange();
  }

  return (
    <form key={saved} onSubmit={(e) => void save(e)} aria-label="Suas dívidas" className={CARD}>
      <SelectField id="debt-kind" label="Que tipo de dívida é" value={kind} onChange={(v) => { setKind(v as DebtKind); setError(null); }}>
        <option value="installments">Parcelas fixas (empréstimo, carnê)</option>
        <option value="revolving">Cartão de crédito atrasado</option>
        <option value="overdraft">Cheque especial</option>
        <option value="other">Outra dívida com juros</option>
      </SelectField>
      <FormField id="debt-name" label={kind === 'installments' ? 'O que é' : 'Com quem é a dívida'} placeholder={kind === 'installments' ? 'Empréstimo' : 'Nome do banco'} maxLength={80} />
      {kind === 'installments' ? (
        <>
          <FormField id="debt-installment" label="Valor de cada parcela" inputMode="decimal" placeholder="310" />
          <FormField id="debt-remaining" label="Quantas parcelas faltam" type="number" inputMode="numeric" min={1} max={120} placeholder="9" />
          <FormField id="debt-next-due" label="Quando vence a próxima" type="date" min={today} />
          <SelectField id="debt-account" label="Sai de qual conta">
            {accounts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
        </>
      ) : (
        <>
          <FormField id="debt-balance" label="Quanto você deve hoje" inputMode="decimal" placeholder="3.000" />
          <FormField id="debt-rate" label="Juros por mês (%)" inputMode="decimal" placeholder="14,5" hint="Está na fatura ou no aplicativo do banco." />
          <FormField id="debt-payment" label="Quanto você consegue pagar por mês" inputMode="decimal" placeholder="300" />
        </>
      )}
      <Button type="submit" className="mt-1 h-12" disabled={sending}>Salvar dívida</Button>
      <FormError message={error} />
    </form>
  );
}
