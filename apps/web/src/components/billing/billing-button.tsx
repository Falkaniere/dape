'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';

interface Props {
  path: '/api/billing/checkout' | '/api/billing/portal';
  body?: { plan: 'basic' | 'plus' };
  children: ReactNode;
  send?: typeof fetch;
  go?: (url: string) => void;
}

/** Asks the server for a provider page (payment or portal) and goes there. */
export function BillingButton({ path, body, children, send = (...a) => fetch(...a), go = (url) => window.location.assign(url) }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    setBusy(true);
    setError(null);
    const r = await requestJson<{ url: string }>(send, path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}),
    });
    if (r.ok && r.body.url) return go(r.body.url);
    setBusy(false);
    setError(r.body.error?.message ?? 'Não deu para abrir agora.');
  }

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" className="h-12" disabled={busy} onClick={() => void open()}>{children}</Button>
      {error !== null && <p role="alert" className="m-0 rounded-xl bg-sky px-4 py-3">{error}</p>}
    </div>
  );
}
