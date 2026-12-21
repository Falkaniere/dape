'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { createAuthenticatorSupabase } from '../../client/authenticator-supabase';
import type { Authenticator } from '../../client/authenticator';
import { Button } from '../button';
import { Field, Label, TITLE_SECTION } from '../styles';

interface Props {
  email: string;
  send?: typeof fetch;
  authenticator?: Authenticator;
  toDelete?: () => void;
}

/** Danger zone: type "excluir" and reconfirm with the code sent to the account email. Irreversible. */
export function DeleteAccount({ email, send = (...a) => fetch(...a), authenticator, toDelete = () => window.location.assign('/login') }: Props) {
  const [confirmation, setConfirmation] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const authenticate = authenticator ?? createAuthenticatorSupabase();
  const wordRight = confirmation.trim().toLowerCase() === 'excluir';

  async function askCode() {
    setBusy(true);
    setError(null);
    const r = await authenticate.sendCode(email);
    setBusy(false);
    if (r.ok) setCodeSent(true);
    else setError(r.message);
  }

  async function deleteValue(e: FormEvent) {
    e.preventDefault();
    if (!wordRight || !/^\d{6}$/.test(code) || busy) return;
    setBusy(true);
    setError(null);
    const r = await send('/api/account/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmation, code }) });
    setBusy(false);
    if (r.ok) toDelete();
    else setError(((await r.json()) as { error?: { message: string } }).error?.message ?? 'Não deu para excluir agora.');
  }

  return (
    <form onSubmit={(e) => void deleteValue(e)} aria-labelledby="title-delete" className="flex flex-col gap-3 rounded-2xl border-2 border-plum bg-white p-4">
      <h2 id="title-delete" className={TITLE_SECTION}>Excluir minha conta</h2>
      <p className="m-0 leading-[1.4]">Isso apaga todos os seus dados e arquivos e não dá para desfazer. Baixe uma cópia antes, se quiser.</p>
      <label htmlFor="confirmation-deletion" className={Label}>Digite &quot;excluir&quot; para confirmar</label>
      <input id="confirmation-deletion" value={confirmation} autoComplete="off" onChange={(e) => setConfirmation(e.target.value)} className={Field} />
      {!codeSent ? (
        <Button type="button" disabled={!wordRight || busy} onClick={() => void askCode()}>Enviar código para meu e-mail</Button>
      ) : (
        <>
          <label htmlFor="code-deletion" className={Label}>Código de 6 dígitos enviado para {email}</label>
          <input id="code-deletion" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className={Field} />
          <Button type="submit" disabled={!wordRight || code.length !== 6 || busy}>Excluir tudo e sair</Button>
        </>
      )}
      {error !== null && <p role="alert" className="rounded-xl bg-sky px-4 py-3">{error}</p>}
    </form>
  );
}
