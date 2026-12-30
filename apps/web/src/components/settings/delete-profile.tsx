'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { createAuthenticatorSupabase } from '../../client/supabase-authenticator';
import { requestJson } from '../../client/request-json';
import type { Authenticator, SignOut } from '../../client/authenticator';
import { Button } from '../button';
import { FIELD, LABEL, TITLE_SECAO } from '../styles';

interface Props {
  email: string;
  send?: typeof fetch;
  authenticator?: Authenticator & SignOut;
  onDelete?: () => void;
}

/** Danger zone: type "excluir" and reconfirm with the code sent to the account e-mail. Irreversible. */
export function DeleteProfile({ email, send = (...a) => fetch(...a), authenticator, onDelete = () => window.location.assign('/sign-in') }: Props) {
  const [confirmation, setConfirmation] = useState('');
  const [code, setCode] = useState('');
  const [sentCode, setSentCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const authenticate = authenticator ?? createAuthenticatorSupabase();
  const correctWord = confirmation.trim().toLowerCase() === 'excluir';

  async function requestCode() {
    setBusy(true);
    setError(null);
    const r = await authenticate.sendCode(email);
    setBusy(false);
    if (r.ok) setSentCode(true);
    else setError(r.message);
  }

  async function deleteValue(e: FormEvent) {
    e.preventDefault();
    if (!correctWord || !/^\d{6}$/.test(code) || busy) return;
    setBusy(true);
    setError(null);
    const r = await requestJson(send, '/api/profile/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmation, code }) });
    if (r.ok) {
      await authenticate.signOut();
      return onDelete();
    }
    setBusy(false);
    setError(r.body.error?.message ?? 'Não deu para excluir agora.');
  }

  return (
    <form onSubmit={(e) => void deleteValue(e)} aria-labelledby="title-delete" className="flex flex-col gap-3 rounded-2xl border-2 border-plum bg-white p-4">
      <h2 id="title-delete" className={TITLE_SECAO}>Excluir minha conta</h2>
      <p className="m-0 leading-[1.4]">Isso apaga todos os seus dados e arquivos e não dá para desfazer. Baixe uma cópia antes, se quiser.</p>
      <label htmlFor="deletion-confirmation" className={LABEL}>Digite &quot;excluir&quot; para confirmar</label>
      <input id="deletion-confirmation" value={confirmation} autoComplete="off" onChange={(e) => setConfirmation(e.target.value)} className={FIELD} />
      {!sentCode ? (
        <Button type="button" disabled={!correctWord || busy} onClick={() => void requestCode()}>Enviar código para meu e-mail</Button>
      ) : (
        <>
          <label htmlFor="deletion-code" className={LABEL}>Código de 6 dígitos enviado para {email}</label>
          <input id="deletion-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} className={FIELD} />
          <Button type="submit" disabled={!correctWord || code.length !== 6 || busy}>Excluir tudo e sair</Button>
        </>
      )}
      {error !== null && <p role="alert" className="rounded-xl bg-sky px-4 py-3">{error}</p>}
    </form>
  );
}
