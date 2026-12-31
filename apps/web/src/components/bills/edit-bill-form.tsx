'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { formatBrl, monthInWords, parseBrlAmount, sameTerms } from '@dape/core';
import type { BillTerms } from '@dape/core';
import type { RegisteredBill } from '@/server/use-cases/bills/get-bills';
import { Button } from '../button';
import { FormError, FormField, SelectField } from '../first-run/form-field';
import { shortBrl } from '../money';
import { TITLE_SECAO } from '../styles';
import { usePost } from '../use-post';

const plainAmount = ({ amount }: BillTerms): string => formatBrl(amount).replace(/^R\$\s*/, '');

/** What happens to the other months: the earlier ones stay, and a change already scheduled for later is replaced. */
function changeNote(months: RegisteredBill['months'], from: RegisteredBill['months'][number], typed: BillTerms | null): string {
  const kept = 'Os meses anteriores e os pagamentos já anotados ficam como estão.';
  const scheduled = months.find((m) => m.from > from.from && !sameTerms(m, from));
  if (scheduled === undefined || typed === null || sameTerms(typed, from)) return kept;
  return `${kept} A mudança marcada para ${monthInWords(scheduled.from)} (${shortBrl(scheduled.amount)}, dia ${scheduled.dueDay}) deixa de valer.`;
}

/** Changes a bill from a month on. Until the user types, amount and day are the ones known for the chosen month. */
export function EditBillForm({ bill, onSaved, send }: { bill: RegisteredBill; onSaved: () => void; send: typeof fetch }) {
  const key = useRef(crypto.randomUUID());
  const [name, setName] = useState(bill.name);
  const [month, setMonth] = useState<string>(bill.months[0]?.from ?? '');
  const [typedAmount, setTypedAmount] = useState<string | null>(null);
  const [typedDay, setTypedDay] = useState<string | null>(null);
  const { sending, error, post } = usePost(send, onSaved);
  const from = bill.months.find((m) => m.from === month);
  if (from === undefined) return null;

  const amountText = typedAmount ?? plainAmount(from);
  const day = typedDay ?? String(from.dueDay);
  const amount = parseBrlAmount(amountText);
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void post('/api/bills/changes', { idempotency_key: key.current, id: bill.id, description: name, amount_text: amountText, due_day: Number(day), from_month: from.from });
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <h2 className={`${TITLE_SECAO} break-words`}>Editar {bill.name}</h2>
      <FormField id="edit-bill-name" label="O que é" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      <FormField id="edit-bill-amount" label="Valor" inputMode="decimal" value={amountText} onChange={(e) => setTypedAmount(e.target.value)} />
      <FormField id="edit-bill-day" label="Dia do vencimento" type="number" inputMode="numeric" min={1} max={31} value={day} onChange={(e) => setTypedDay(e.target.value)} />
      <SelectField id="edit-bill-month" label="Valor e dia valem a partir de" value={month} onChange={setMonth}>
        {bill.months.map((m) => <option key={m.from} value={m.from}>{monthInWords(m.from)}</option>)}
      </SelectField>
      <p className="m-0 text-[15px] leading-[1.4] text-muted">{changeNote(bill.months, from, amount.ok ? { amount: amount.value, dueDay: Number(day) } : null)}</p>
      <Button type="submit" className="h-[52px] text-lg" disabled={sending}>Salvar</Button>
      <FormError message={error} />
    </form>
  );
}
