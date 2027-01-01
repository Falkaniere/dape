'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { validateEmail } from '../sign-in/validation';
import { usePost } from '../use-post';

const INVALID = 'Confira o e-mail: ele precisa ter o formato nome@exemplo.com.';

/** Leaves the e-mail on the waitlist. The answer is the same for who was already there. */
export function WaitlistForm({ send = (...a) => fetch(...a) }: { send?: typeof fetch }) {
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [joined, setJoined] = useState(false);
  const trap = useRef<HTMLInputElement>(null);
  const done = useRef<HTMLParagraphElement>(null);
  const { sending, error, post } = usePost(send, () => setJoined(true));
  // The button that had the focus is gone.
  useEffect(() => { if (joined) done.current?.focus(); }, [joined]);

  async function join(e: FormEvent) {
    e.preventDefault();
    const valid = validateEmail(email);
    setInvalid(!valid);
    if (valid) await post('/api/waitlist', { email: email.trim(), website: trap.current?.value ?? '' });
  }

  if (joined) {
    return (
      <p ref={done} role="status" tabIndex={-1} className="mt-2.5 rounded-xl bg-plum-2 px-4 py-3 text-[17px] leading-[1.4]">
        Pronto, você está na lista. Quando for a sua vez, avisamos em <strong className="break-all">{email.trim()}</strong>.
      </p>
    );
  }
  const message = invalid ? INVALID : error;
  return (
    <form onSubmit={(e) => void join(e)} noValidate className="mt-2.5 flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="waitlist-email" className="text-[15px] font-bold">Seu e-mail</label>
        <input
          id="waitlist-email" type="email" autoComplete="email" placeholder="voce@email.com" value={email} onChange={(e) => setEmail(e.target.value)}
          className="h-[50px] w-full rounded-xl border-0 bg-white px-4 text-base text-plum"
        />
      </div>
      {/* Robots fill every field they find; no person sees this one. */}
      <div hidden><input ref={trap} name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" /></div>
      <button type="submit" disabled={sending} className="h-[52px] rounded-xl border-0 bg-accent text-lg font-bold text-plum disabled:opacity-60">Entrar na lista</button>
      {message !== null && <p role="alert" className="rounded-xl bg-plum-2 px-4 py-3 text-[15px] leading-[1.4]">{message}</p>}
      <p className="text-[15px] leading-[1.4] text-plum-soft">
        Usamos seu e-mail só para avisar sobre o acesso. <Link href="/privacy" className="text-white underline underline-offset-[3px]">Política de privacidade</Link>
      </p>
    </form>
  );
}
