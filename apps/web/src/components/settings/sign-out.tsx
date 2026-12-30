'use client';

import { useState } from 'react';
import { createAuthenticatorSupabase } from '../../client/supabase-authenticator';
import type { SignOut as Session } from '../../client/authenticator';
import { BUTTON_CONTORNO, CARD, TITLE_SECAO } from '../styles';

interface Props {
  email?: string | undefined;
  session?: Session;
  /** Loads the page again, so nothing read before stays in memory. */
  onLeave?: () => void;
}

export function SignOut({ email, session, onLeave = () => window.location.assign('/sign-in') }: Props) {
  const [leaving, setLeaving] = useState(false);

  async function leave() {
    if (leaving) return;
    setLeaving(true);
    await (session ?? createAuthenticatorSupabase()).signOut();
    onLeave();
  }

  return (
    <section aria-labelledby="title-sign-out" className={CARD}>
      <h2 id="title-sign-out" className={TITLE_SECAO}>Sua conta</h2>
      {email !== undefined && <p className="m-0 leading-[1.4] break-words">Você entrou com {email}.</p>}
      <button type="button" className={`${BUTTON_CONTORNO} self-start disabled:opacity-50`} disabled={leaving} onClick={() => void leave()}>{leaving ? 'Saindo…' : 'Sair da conta'}</button>
    </section>
  );
}
