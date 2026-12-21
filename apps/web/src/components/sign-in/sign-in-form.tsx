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

  return (
    <form onSubmit={step === 'email' ? sendEmail : sendCode} noValidate className="flex flex-col gap-4">
      {step === 'email' ? (
        <>
          <p>Sem senha: você recebe um código de 6 números no e-mail.</p>
          <label htmlFor="email">Seu e-mail</label>
          <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" disabled={sending}>Enviar código</button>
        </>
      ) : (
        <>
          <p>Enviamos um código para {email.trim()}.</p>
          <label htmlFor="code">Código de 6 números</label>
          <input
            id="code" inputMode="numeric" autoComplete="one-time-code" value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <button type="submit" disabled={sending}>Entrar</button>
          <button type="button" onClick={() => { setStep('email'); setCode(''); setError(null); }}>Usar outro e-mail</button>
        </>
      )}
      {error !== null && <p role="alert">{error}</p>}
    </form>
  );
}
