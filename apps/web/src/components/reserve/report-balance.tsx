'use client';

import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';
import { FIELD } from '../styles';

export function ReportBalance({ accountId, accountName, send = (...a) => fetch(...a), onChange }: {
  accountId: string; accountName: string; send?: typeof fetch; onChange?: () => void;
}) {
  const router = useRouter?.();
  const key = useRef(crypto.randomUUID());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending) return;
    const f = new FormData(e.currentTarget);
    setSending(true);
    setError(null);
    setOk(false);
    const r = await requestJson(send, '/api/registry/balances', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotency_key: key.current, account_id: accountId, amount_text: String(f.get('balance') ?? ''), negative: f.get('negative') === 'on' }),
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
    <form onSubmit={(e) => void save(e)} aria-label={`Informar saldo de ${accountName}`} className="flex flex-col gap-2 pb-2">
      <label htmlFor={id} className="text-[15px] font-bold">Saldo de hoje de {accountName}</label>
      <input id={id} className={FIELD} name="balance" inputMode="decimal" placeholder="1.918" required />
      <label className="flex min-h-11 items-center gap-3 text-[15px]"><input type="checkbox" className="size-5 accent-accent" name="negative" /> Está no vermelho (negativo)</label>
      <Button type="submit" className="h-12" disabled={sending}>Informar saldo</Button>
      {ok && <p role="status" className="font-bold">Saldo atualizado.</p>}
      {error !== null && <p role="alert" className="rounded-xl bg-sky px-4 py-3 text-plum">{error}</p>}
    </form>
  );
}
