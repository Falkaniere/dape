'use client';

import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '../button';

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
    const r = await send('/api/registry/balances', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotency_key: key.current, account_id: accountId, amount_text: String(f.get('balance') ?? ''), negative: f.get('negative') === 'on' }),
    });
    const body = (await r.json()) as { error?: { message: string } };
    setSending(false);
    if (r.ok) {
      setOk(true);
      key.current = crypto.randomUUID();
      (onChange ?? (() => router?.refresh()))();
    } else setError(body.error?.message ?? 'Não deu para salvar agora.');
  }

  const id = `saldo-${accountId}`;
  return (
    <form onSubmit={(e) => void save(e)} aria-label={`Informar saldo de ${accountName}`} className="mt-2 flex flex-col gap-2">
      <label htmlFor={id}>Saldo de hoje de {accountName}</label>
      <input id={id} name="balance" inputMode="decimal" placeholder="1.918" required />
      <label><input type="checkbox" name="negative" /> Está no vermelho (negativo)</label>
      <Button type="submit" disabled={sending}>Informar saldo</Button>
      {ok && <p role="status">Saldo atualizado.</p>}
      {error !== null && <p role="alert">{error}</p>}
    </form>
  );
}
