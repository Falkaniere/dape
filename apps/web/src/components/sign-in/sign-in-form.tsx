'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Authenticator } from '@/client/authenticator';
import { validateCode, validateEmail } from './validation';

interface Props {
  authenticator: Authenticator;
  onSuccess: () => void;
}

type Step = 'email' | 'code';

const STYLE_TITLE = 'm-0 font-heading text-[28px] font-extrabold leading-[1.1]';
const STYLE_TEXT = 'text-[15px] leading-[1.4] text-plum-soft';
const STYLE_LABEL = 'text-[15px] font-bold';
const STYLE_FIELD = 'h-[50px] w-full rounded-xl border-0 bg-white px-4 text-base text-plum';
const STYLE_MAIN_BUTTON = 'mt-1.5 h-[52px] rounded-xl border-0 bg-accent text-lg font-bold text-plum disabled:opacity-60';
const STYLE_BUTTON_SECONDARY = 'h-12 rounded-xl border border-plum-soft bg-transparent text-base text-white';
const STYLE_FOCUS = '[&_:focus-visible]:outline-3 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-destaque';

/** Passwordless sign-in: e-mail → 6-digit code. The format is validated before any call to the server. */
export function SignInForm({ authenticator, onSuccess }: Props) {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function sendEmail(e: FormEvent) {
    e.preventDefault();
    if (!validateEmail(email)) return setError('Confira o e-mail: ele precisa ter o formato nome@exemplo.com.');
    setError(null);
    setSending(true);
    const r = await authenticator.sendCode(email.trim());
    setSending(false);
    if (!r.ok) return setError(r.message);
    setStep('code');
  }

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    const v = validateCode(code);
    if (!v.ok) return setError(v.message);
    setError(null);
    setSending(true);
    const r = await authenticator.verifyCode(email.trim(), v.code);
    setSending(false);
    if (!r.ok) return setError(r.message);
    onSuccess();
  }

  function voltarForEmail() {
    setStep('email');
    setCode('');
    setError(null);
  }

  return (
    <form onSubmit={step === 'email' ? sendEmail : sendCode} noValidate className={`m-0 flex flex-col gap-3 ${STYLE_FOCUS}`}>
      {step === 'email' ? (
        <>
          <h1 className={STYLE_TITLE}>Comece seu mapa</h1>
          <p className={STYLE_TEXT}>Sem senha: você recebe um código de 6 números no e-mail.</p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className={STYLE_LABEL}>Seu e-mail</label>
            <input
              id="email" type="email" autoComplete="email" placeholder="voce@email.com" className={STYLE_FIELD}
              value={email} onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <button type="submit" disabled={sending} className={STYLE_MAIN_BUTTON}>Enviar código</button>
        </>
      ) : (
        <>
          <h1 className={STYLE_TITLE}>Confira seu e-mail</h1>
          <p className={STYLE_TEXT}>Enviamos um código para {email.trim()}.</p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="code" className={STYLE_LABEL}>Código de 6 números</label>
            <input
              id="code" inputMode="numeric" autoComplete="one-time-code" className={`${STYLE_FIELD} tracking-[0.3em]`}
              value={code} onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <button type="submit" disabled={sending} className={STYLE_MAIN_BUTTON}>Entrar</button>
          <button type="button" onClick={voltarForEmail} className={STYLE_BUTTON_SECONDARY}>Usar outro e-mail</button>
        </>
      )}
      {error !== null && (
        <p role="alert" className="rounded-xl bg-plum-2 px-4 py-3 text-[15px] leading-[1.4] text-white">{error}</p>
      )}
    </form>
  );
}
