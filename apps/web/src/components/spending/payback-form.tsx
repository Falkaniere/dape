'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { formatBrl } from '@dape/core';
import type { SpendingPerson } from '@/server/use-cases/spending/get-spending';
import { requestJson } from '../../client/request-json';
import type { PaymentMethodOption } from '../accounts/transaction-form';
import { Button } from '../button';
import { dayAndMonth } from '../day-wording';
import { FormError, FormField, SelectField } from '../first-run/form-field';
import { shortBrl } from '../money';
import { TITLE_SECAO } from '../styles';

interface Props {
  person: SpendingPerson;
  accounts: readonly PaymentMethodOption[];
  /** `repeated`: an earlier attempt had already been saved, so later changes did not enter. */
  onSaved: (repeated: boolean) => void;
  send: typeof fetch;
}

/** Records money that ALREADY came in: an income tied to the purchase. What was only promised never enters the sums. */
export function PaybackForm({ person, accounts, onSaved, send }: Props) {
  const key = useRef(crypto.randomUUID());
  const [receivableId, setReceivableId] = useState(person.debts[0]?.receivableId ?? '');
  const [state, setState] = useState<{ sending: boolean; error: string | null; repeated: boolean }>({ sending: false, error: null, repeated: false });
  const debt = person.debts.find((d) => d.receivableId === receivableId);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state.sending) return;
    const f = new FormData(e.currentTarget);
    setState({ ...state, sending: true, error: null });
    const r = await requestJson<{ suspicions: string[]; repeated?: boolean }>(send, '/api/transactions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotency_key: key.current, confirm_anyway: state.repeated, type: 'income', amount_text: String(f.get('payback-amount') ?? ''), description: `${person.nickname} pagou`,
        date_text: String(f.get('payback-date') ?? '').trim() || null, payment_method_id: String(f.get('payback-account') ?? ''), destination_id: null, installments_text: null,
        interest_text: null, category: null, reversed_transaction_id: null, link_id: receivableId, nickname_counterpart: null,
      }),
    });
    const repeated = r.status === 409 && r.body.suspicions !== undefined;
    setState({ sending: false, repeated, error: r.ok || repeated ? null : (r.body.error?.message ?? 'Não deu para salvar agora. Tente de novo.') });
    if (r.ok) onSaved(r.body.repeated === true);
  }

  return (
    <form onSubmit={(e) => void save(e)} onChange={() => setState({ ...state, repeated: false })} className="flex flex-col gap-3">
      <h2 className={TITLE_SECAO}>{person.nickname} pagou?</h2>
      <p className="m-0 text-[15px] leading-[1.4]">Anote só o que já entrou na sua conta.</p>
      {person.debts.length > 1 && (
        <SelectField id="payback-debt" label="De qual compra" value={receivableId} onChange={setReceivableId}>
          {person.debts.map((d) => <option key={d.receivableId} value={d.receivableId}>{d.description}, {dayAndMonth(d.date)}: faltam {shortBrl(d.left)}</option>)}
        </SelectField>
      )}
      <FormField key={receivableId} id="payback-amount" label="Quanto entrou" inputMode="decimal" defaultValue={debt === undefined ? '' : formatBrl(debt.left).replace(/^R\$\s*/, '')} />
      <SelectField id="payback-account" label="Em qual conta">
        {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </SelectField>
      <FormField id="payback-date" label="Quando (opcional)" placeholder="hoje, ontem ou 28/12" required={false} />
      {state.repeated && <p role="alert" className="m-0 rounded-xl bg-sky px-4 py-3">Parece que essa entrada já foi anotada.</p>}
      <Button type="submit" className="h-[52px] text-lg" disabled={state.sending}>{state.repeated ? 'Anotar mesmo assim' : 'Anotar pagamento'}</Button>
      <FormError message={state.error} />
    </form>
  );
}
