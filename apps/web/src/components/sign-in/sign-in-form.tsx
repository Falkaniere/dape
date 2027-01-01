'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Authenticator } from '@/client/authenticator';
import { validateCode, validateEmail } from './validation';

/** Both modes use the same e-mail code; only the words change. */
export type SignInMode = 'new' | 'returning';

interface Props {
  authenticator: Authenticator;
  onSuccess: () => void;
  initialMode?: SignInMode;
  /** Accounts only for who was invited: there is nothing to choose between creating and entering. */
  inviteOnly?: boolean;
}

const MODES: Record<SignInMode, { tab: string; title: string; text: string }> = {
  new: { tab: 'Criar conta', title: 'Crie sua conta', text: 'Sem senha: você recebe um código de 6 números no e-mail.' },
  returning: { tab: 'Entrar', title: 'Que bom te ver de novo', text: 'Sem senha: enviamos um código de 6 números para o seu e-mail.' },
};

const INVITE_ONLY = { title: 'Entre no dápé', text: 'Para quem já tem conta ou recebeu um convite. Sem senha: enviamos um código de 6 números para o seu e-mail.' };

type Step = 'email' | 'code';

const STYLE_TITLE = 'm-0 font-heading text-[28px] font-extrabold leading-[1.1]';
const STYLE_TEXT = 'text-[15px] leading-[1.4] text-plum-soft';
const STYLE_LABEL = 'text-[15px] font-bold';
const STYLE_FIELD = 'h-[50px] w-full rounded-xl border-0 bg-white px-4 text-base text-plum';
const STYLE_MAIN_BUTTON = 'mt-1.5 h-[52px] rounded-xl border-0 bg-accent text-lg font-bold text-plum disabled:opacity-60';
const STYLE_BUTTON_SECONDARY = 'h-12 rounded-xl border border-plum-soft bg-transparent text-base text-white';

function ModeSwitch({ mode, onChange }: { mode: SignInMode; onChange: (m: SignInMode) => void }) {
  return (
    <div role="group" aria-label="Criar conta ou entrar" className="grid grid-cols-2 gap-1 rounded-xl bg-plum-2 p-1">
      {(Object.keys(MODES) as SignInMode[]).map((m) => (
        <button
          key={m} type="button" aria-pressed={m === mode} onClick={() => onChange(m)}
          className={`h-11 rounded-[9px] border-0 text-base font-bold ${m === mode ? 'bg-accent text-plum' : 'bg-transparent text-white'}`}
        >
          {MODES[m].tab}
        </button>
      ))}
    </div>
  );
}

/** Passwordless sign-in: e-mail → 6-digit code. The format is validated before any call to the server. */
export function SignInForm({ authenticator, onSuccess, initialMode = 'new', inviteOnly = false }: Props) {
  const [mode, setMode] = useState<SignInMode>(initialMode);
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const words = inviteOnly ? INVITE_ONLY : MODES[mode];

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
    <form onSubmit={step === 'email' ? sendEmail : sendCode} noValidate className="m-0 flex flex-col gap-3">
      {step === 'email' ? (
        <>
          <h1 className={STYLE_TITLE}>{words.title}</h1>
          {!inviteOnly && <ModeSwitch mode={mode} onChange={setMode} />}
          <p className={STYLE_TEXT}>{words.text}</p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className={STYLE_LABEL}>Seu e-mail</label>
            <input
              id="email" type="email" autoComplete="email" placeholder="voce@email.com" className={STYLE_FIELD}
              value={email} onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <button type="submit" disabled={sending} className={STYLE_MAIN_BUTTON}>Enviar código</button>
          {inviteOnly && (
            <Link href="/onboarding" className="flex min-h-11 items-center self-center text-base text-white underline underline-offset-[3px]">Ainda não tenho convite</Link>
          )}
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
