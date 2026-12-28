'use client';

import { useState } from 'react';
import { requestJson } from '../../client/request-json';

const GENERIC_ERROR = 'Não deu para salvar agora. Tente de novo.';

export interface Post {
  sending: boolean;
  error: string | null;
  /** True when it was saved. */
  post: (url: string, body?: unknown) => Promise<boolean>;
}

/** One request at a time, with the reason when it is refused. */
export function usePost(send: typeof fetch, onSaved: () => void): Post {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return {
    sending, error,
    post: async (url, body) => {
      if (sending) return false;
      setSending(true);
      setError(null);
      const r = await requestJson(send, url, { method: 'POST', ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
      setSending(false);
      if (r.ok) onSaved();
      else setError(r.body.error?.message ?? GENERIC_ERROR);
      return r.ok;
    },
  };
}
