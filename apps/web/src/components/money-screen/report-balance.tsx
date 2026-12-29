'use client';

import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { add, cents, parseBrlAmount } from '@dape/core';
import type { Cents } from '@dape/core';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';
import { shortBrl } from '../money';
import { BUTTON_CONTORNO, FIELD } from '../styles';

/** What the user typed, still to be saved. */
interface Typed {
  text: string;
  negative: boolean;
}

function amountOf({ text, negative }: Typed): Cents | null {
  const read = parseBrlAmount(text);
  if (!read.ok) return null;
  return negative ? cents(-read.value) : read.value;
}


interface Props {
  accountId: string;
  accountName: string;
  /** What the reserve has today: to report less than that, the app asks first. */
  reserveNow?: Cents | null;
  send?: typeof fetch;
  onChange?: () => void;
}

export function ReportBalance({ accountId, accountName, reserveNow = null, send = (...a) => fetch(...a), onChange }: Props) {
  const router = useRouter?.();
  const key = useRef(crypto.randomUUID());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [taking, setTaking] = useState<{ typed: Typed; newBalance: Cents; out: Cents } | null>(null);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    const f = new FormData(e.currentTarget);
    const typed = { text: String(f.get('balance') ?? ''), negative: f.get('negative') === 'on' };
    const newBalance = amountOf(typed); // what cannot be read is refused by the server, with the reason
    if (reserveNow !== null && newBalance !== null && newBalance < reserveNow) {
      setOk(false);
      setError(null);
      setTaking({ typed, newBalance, out: add(reserveNow, cents(-newBalance)) });
    } else void save(typed);
  }

  async function save({ text, negative }: Typed) {
    setTaking(null);
    setSending(true);
    setError(null);
    setOk(false);
    const r = await requestJson(send, '/api/registry/balances', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotency_key: key.current, account_id: accountId, amount_text: text, negative }),
    });
    setSending(false);
    if (r.ok) {
      setOk(true);
      key.current = crypto.randomUUID();
      (onChange ?? (() => router?.refresh()))();
    } else setError(r.body.error?.message ?? 'Não deu para salvar agora.');
  }

  const id = useId(); // the same account may have two of these forms on one screen
  return (
    <form onSubmit={submit} aria-label={`Informar saldo de ${accountName}`} className="flex flex-col gap-2 pb-2">
      <label htmlFor={id} className="text-[15px] font-bold">Saldo de hoje de {accountName}</label>
      <input id={id} className={FIELD} name="balance" inputMode="decimal" placeholder="1.918" required readOnly={taking !== null} />
      <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" className="size-5 accent-accent" name="negative" /> Está no vermelho (negativo)</label>
      {taking === null ? <Button type="submit" className="h-12" disabled={sending}>Informar saldo</Button> : (
        <div role="group" aria-labelledby={`${id}-taking`} className="flex flex-col gap-2.5 rounded-2xl bg-sky-2 p-3.5">
          <strong id={`${id}-taking`}>Tirar {shortBrl(taking.out)} da reserva?</strong>
          <p className="m-0">O novo saldo dela será {shortBrl(taking.newBalance)}. Hoje ela tem {shortBrl(cents(reserveNow ?? 0))}.</p>
          <div className="flex flex-wrap gap-2.5">
            <Button className="flex-1 !px-2" onClick={() => void save(taking.typed)}>Tirar da reserva</Button>
            <button type="button" className={`${BUTTON_CONTORNO} flex-1 bg-white`} onClick={() => setTaking(null)}>Voltar</button>
          </div>
        </div>
      )}
      {ok && <p role="status" className="font-bold">Saldo atualizado.</p>}
      {error !== null && <p role="alert" className="rounded-xl bg-sky px-4 py-3 text-plum">{error}</p>}
    </form>
  );
}
