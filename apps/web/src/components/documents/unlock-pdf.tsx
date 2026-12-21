'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { unlockPdf } from '../../client/pdf/unlock';
import type { UnlockResult } from '../../client/pdf/unlock';
import { Button } from '../button';
import { Field, Label } from '../styles';

interface Props {
  bytes: Uint8Array;
  toUnlock: (bytesWithoutPassword: Uint8Array) => void;
  unlock?: (bytes: Uint8Array, password: string) => Promise<UnlockResult>;
}

/** The password lives only in this local state, is erased on submit and never leaves the browser: only the unlocked PDF goes on. */
export function UnlockPdf({ bytes, toUnlock, unlock = (b, s) => unlockPdf(b, s) }: Props) {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function tryValue(e: FormEvent) {
    e.preventDefault();
    if (busy || password === '') return;
    const typed = password;
    setPassword('');
    setBusy(true);
    setMessage(null);
    const r = await unlock(bytes, typed);
    setBusy(false);
    if (r.type === 'ok') toUnlock(r.bytes);
    else if (r.type === 'password_wrong' || r.type === 'password_required') setMessage('A senha não confere. Tente de novo.');
    else setMessage('Não consegui abrir esse PDF.');
  }

  return (
    <form onSubmit={(e) => void tryValue(e)} className="flex flex-col gap-3 rounded-2xl bg-white p-4" aria-label="Desbloquear PDF">
      <p>Este PDF tem senha. Digite a senha para eu ler a fatura. Ela fica só no seu aparelho e não é enviada.</p>
      <label htmlFor="pdf-password" className={Label}>Senha do PDF</label>
      <input id="pdf-password" type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} className={Field} />
      <Button type="submit" disabled={busy || password === ''}>Desbloquear</Button>
      {message !== null && <p role="alert">{message}</p>}
    </form>
  );
}
