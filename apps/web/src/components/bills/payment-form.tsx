'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { civilDate, formatBrl, parseBrlAmount } from '@dape/core';
import type { CivilDate, Payable } from '@dape/core';
import type { PayingAccount } from '@/server/use-cases/bills/get-bills';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';
import { FormError, FormField, SelectField } from '../first-run/form-field';
import { LABEL, TITLE_SECAO } from '../styles';
import { SettleStatement } from './settle-statement';
import { balanceNote, differentAmountNote, payableTitle } from './wording';

interface Props {
  item: Payable;
  accounts: readonly PayingAccount[];
  today: CivilDate;
  /** `repeated`: an earlier attempt had already been saved, so later changes did not enter. */
  onSaved: (transactionId: string, repeated: boolean) => void;
  /** Nothing else is owed in the statement, without another payment. */
  onSettled: () => void;
  send: typeof fetch;
}

/** Confirms a payment. It comes filled with what was expected; amount, day and account can be what really happened. */
export function PaymentForm({ item, accounts, today, onSaved, onSettled, send }: Props) {
  const key = useRef(crypto.randomUUID());
  const [amountText, setAmountText] = useState(formatBrl(item.amount).replace(/^R\$\s*/, ''));
  const [date, setDate] = useState<string>(today);
  const [accountId, setAccountId] = useState(accounts.find((a) => a.id === item.accountId)?.id ?? accounts[0]?.id ?? '');
  const [settles, setSettles] = useState(false);
  const [state, setState] = useState<{ sending: boolean; error: string | null; suspicions: string[] | null }>({ sending: false, error: null, suspicions: null });
  const change = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setState({ ...state, suspicions: null });
  };
  const paying = parseBrlAmount(amountText);
  const isPartial = item.kind === 'statement' && paying.ok && paying.value < item.amount;
  const notes = [differentAmountNote(item, paying.ok ? paying.value : null, settles), date === '' ? null : balanceNote(civilDate(date), accounts.find((a) => a.id === accountId))].filter((n) => n !== null);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state.sending) return;
    setState({ ...state, sending: true, error: null });
    const r = await requestJson<{ transaction_id: string; suspicions: string[]; repeated: boolean }>(send, '/api/bills/payments', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotency_key: key.current, kind: item.kind, id: item.id, reference_month: item.referenceMonth, amount_text: amountText, date, account_id: accountId,
        confirm_anyway: state.suspicions !== null, ...(isPartial && { settles }),
      }),
    });
    const suspicions = r.status === 409 && r.body.suspicions !== undefined ? r.body.suspicions : null;
    setState({ sending: false, suspicions, error: r.ok || suspicions !== null ? null : (r.body.error?.message ?? 'Não deu para salvar agora. Tente de novo.') });
    if (r.ok) onSaved(r.body.transaction_id ?? '', r.body.repeated === true);
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-3">
        <h2 className={`${TITLE_SECAO} break-words`}>{payableTitle(item, today)}: já pagou?</h2>
        <FormField id="payment-amount" label="Quanto você pagou" inputMode="decimal" value={amountText} onChange={(e) => change(setAmountText)(e.target.value)} />
        {isPartial && (
          <fieldset className="m-0 flex flex-col border-0 p-0">
            <legend className={LABEL}>É menos do que o app tem nesta fatura</legend>
            {([[false, 'Paguei só uma parte'], [true, 'Quitei: o banco cobrou só isso']] as const).map(([value, label]) => (
              <label key={label} className="flex min-h-11 items-center gap-3">
                <input type="radio" name="payment-settles" className="size-5 flex-none accent-accent" checked={settles === value} onChange={() => setSettles(value)} />
                {label}
              </label>
            ))}
          </fieldset>
        )}
        <FormField id="payment-date" label="Em que dia" type="date" max={today} value={date} onChange={(e) => change(setDate)(e.target.value)} />
        <SelectField id="payment-account" label="De qual conta saiu" value={accountId} onChange={change(setAccountId)}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </SelectField>
        {notes.map((n) => <p key={n} className="m-0 text-[15px] leading-[1.4] text-muted">{n}</p>)}
        {state.suspicions !== null && (
          <p role="alert" className="m-0 rounded-xl bg-sky px-4 py-3">
            Parece que esse pagamento já foi lançado: {state.suspicions.join(', ')}. Se for o mesmo, desfaça o outro, em Gastos ou nas contas pagas, senão o valor sai duas vezes.
          </p>
        )}
        <Button type="submit" className="h-[52px] text-lg" disabled={state.sending}>{state.suspicions === null ? 'Já paguei' : 'É outro, anotar mesmo assim'}</Button>
        <FormError message={state.error} />
      </form>
      {item.alreadyPaid > 0 && <SettleStatement id={item.id} onSettled={onSettled} send={send} />}
    </div>
  );
}
