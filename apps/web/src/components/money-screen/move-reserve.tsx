'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { cents, parseBrlAmount } from '@dape/core';
import type { Cents } from '@dape/core';
import type { MoneyAccount } from '@/server/use-cases/get-reserve';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';
import { WarningIcon } from '../now/icons';
import { shortBrl } from '../money';
import { BUTTON_CONTORNO, FIELD, LABEL } from '../styles';

type Direction = 'use' | 'save';

interface Props {
  reserves: MoneyAccount[];
  accounts: MoneyAccount[];
  onDone: () => void;
  onCancel: () => void;
  send?: typeof fetch;
}

function Choice({ id, label, options, value, onChange }: { id: string; label: string; options: MoneyAccount[]; value: string; onChange: (id: string) => void }) {
  if (options.length < 2) return null;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={LABEL}>{label}</label>
      <select id={id} className={FIELD} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
    </div>
  );
}

const PRESSED = 'h-12 rounded-xl text-base text-plum';

/** Taking from the reserve or putting in it, with where both end up before anything is saved. Only accounts with a balance. */
export function MoveReserve({ reserves, accounts, onDone, onCancel, send = (...a) => fetch(...a) }: Props) {
  const known = (list: MoneyAccount[]) => list.filter((a) => a.balance !== null);
  const [from, to] = [known(reserves), known(accounts)];
  const [direction, setDirection] = useState<Direction>('use');
  const [reserveId, setReserveId] = useState(from[0]?.id ?? '');
  const [accountId, setAccountId] = useState(to[0]?.id ?? '');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const key = useRef(crypto.randomUUID());
  const reserved = from.find((a) => a.id === reserveId)?.balance ?? null;
  const held = to.find((a) => a.id === accountId)?.balance ?? null;
  if (reserved === null || held === null) return null;

  const read = parseBrlAmount(text);
  const amount: Cents = read.ok && read.value > 0 ? read.value : cents(0);
  const source = direction === 'use' ? reserved : held;
  const tooMuch = amount > source ? `A ${direction === 'use' ? 'reserva' : 'conta'} tem ${shortBrl(source)}.` : null;
  const moved = direction === 'use' ? amount : -amount;
  const error = tooMuch ?? refused;

  function edit(change: () => void) {
    setRefused(null);
    key.current = crypto.randomUUID();
    change();
  }

  async function confirm(e: FormEvent) {
    e.preventDefault();
    if (sending || amount === 0 || tooMuch !== null) return;
    setSending(true);
    const r = await requestJson(send, '/api/reserve/move', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotency_key: key.current, reserve_account_id: reserveId, account_id: accountId, amount_text: text, direction }),
    });
    setSending(false);
    if (r.ok) onDone();
    else setRefused(r.body.error?.message ?? 'Não deu para salvar agora.');
  }

  const toggle = (value: Direction, label: string) => (
    <button
      type="button" aria-pressed={direction === value} onClick={() => edit(() => setDirection(value))}
      className={`${PRESSED} ${direction === value ? 'border-2 border-plum bg-sky font-bold' : 'border border-field-border bg-white'}`}
    >
      {label}
    </button>
  );
  const row = (label: string, value: number) => (
    <tr className="border-t border-line first:border-t-0">
      <th scope="row" className="py-2 text-left font-normal">{label}</th>
      <td className="py-2 text-right font-bold whitespace-nowrap">{tooMuch === null ? shortBrl(cents(value)) : '–'}</td>
    </tr>
  );

  return (
    <form onSubmit={(e) => void confirm(e)} className="m-0 flex flex-col gap-3.5">
      <h2 className="m-0 font-heading text-[22px] font-bold">Usar ou guardar na reserva</h2>
      <div className="grid grid-cols-2 gap-2">{toggle('use', 'Usar da reserva')}{toggle('save', 'Guardar nela')}</div>
      <Choice id="move-reserve" label="Qual reserva" options={from} value={reserveId} onChange={(id) => edit(() => setReserveId(id))} />
      <Choice id="move-account" label="Qual conta" options={to} value={accountId} onChange={(id) => edit(() => setAccountId(id))} />
      <label className="flex flex-col gap-1.5 text-[15px] font-bold">
        Valor, em reais
        <input className={`${FIELD} text-[22px] font-normal`} inputMode="decimal" autoComplete="off" value={text} onChange={(e) => edit(() => setText(e.target.value))} />
      </label>
      <table className="w-full border-collapse text-base"><tbody>{row('Reserva fica com', reserved - moved)}{row('Conta fica com', held + moved)}</tbody></table>
      <p className="m-0 text-[14px] leading-[1.4] text-muted">Estes passam a ser os saldos de hoje. O que você anotar hoje não muda nenhum dos dois.</p>
      {error !== null && <p role="alert" className="m-0 flex gap-1.5 text-[15px] text-alert"><WarningIcon />{error}</p>}
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" className={`${BUTTON_CONTORNO} h-12 bg-white`} onClick={onCancel}>Cancelar</button>
        <Button type="submit" className="h-12" disabled={sending || amount === 0 || tooMuch !== null}>Confirmar</Button>
      </div>
    </form>
  );
}
