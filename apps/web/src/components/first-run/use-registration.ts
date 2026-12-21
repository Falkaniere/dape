'use client';

import { useRef, useState } from 'react';

const GENERIC_ERROR = 'Não deu para salvar agora. Tente de novo.';

export type Registration = { ok: true; id: string } | { ok: false; duplicate?: boolean };

/** Sends one registration at a time. The idempotency key of each route only changes after a success, so a retry never duplicates. */
export function useRegistration(send: typeof fetch) {
  const keys = useRef(new Map<string, string>());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function register(url: string, body: Record<string, unknown>): Promise<Registration> {
    const key = keys.current.get(url) ?? crypto.randomUUID();
    keys.current.set(url, key);
    setSending(true);
    setError(null);
    try {
      const r = await send(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idempotency_key: key, ...body }) });
      const response = (await r.json()) as { id?: string; transaction_id?: string; error?: { message: string }; suspicions?: string[] };
      if (!r.ok) {
        setError(response.error?.message ?? GENERIC_ERROR);
        return r.status === 409 && response.suspicions ? { ok: false, duplicate: true } : { ok: false };
      }
      keys.current.delete(url);
      return { ok: true, id: response.id ?? response.transaction_id ?? '' };
    } catch {
      setError(GENERIC_ERROR);
      return { ok: false };
    } finally {
      setSending(false);
    }
  }

  return { register, sending, error, setError };
}
