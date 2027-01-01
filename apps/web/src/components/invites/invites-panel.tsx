'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { requestJson } from '../../client/request-json';
import type { WaitlistEntry } from '../../server/ports/waitlist-repository';
import { Button } from '../button';
import { validateEmail } from '../sign-in/validation';
import { BUTTON_CONTORNO, BUTTON_TEXT, CARD, FIELD, LABEL, TITLE_SECAO, WARNING } from '../styles';
import { inviteMailto } from './invite-message';

const DAY = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'America/Sao_Paulo' });
const day = (instant: string) => DAY.format(new Date(instant));

/** Who waits and who was invited. Inviting opens the access; the message to the person leaves from the admin's own e-mail. */
export function InvitesPanel({ entries, send = (...a) => fetch(...a) }: { entries: readonly WaitlistEntry[]; send?: typeof fetch }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const waiting = entries.filter((e) => e.invitedAt === null);
  const invited = entries.filter((e) => e.invitedAt !== null);

  async function change(method: 'POST' | 'DELETE', target: string, done: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setError(null);
    setNotice('');
    const r = await requestJson(send, '/api/invites', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: target }) });
    setBusy(false);
    if (r.ok) {
      setNotice(done);
      router.refresh();
    } else setError(r.body.error?.message ?? 'Não deu para salvar agora. Tente de novo.');
    return r.ok;
  }
  const invite = (target: string) => change('POST', target, `${target} já pode entrar. Falta avisar: toque em "Avisar por e-mail".`);
  const remove = (target: string) => change('DELETE', target, `${target} saiu da lista.`);

  async function inviteTyped(e: FormEvent) {
    e.preventDefault();
    if (!validateEmail(email)) return setError('Confira o e-mail: ele precisa ter o formato nome@exemplo.com.');
    if (await invite(email.trim().toLowerCase())) setEmail('');
  }

  const removeButton = (target: string, label: string) => (
    <button type="button" disabled={busy} aria-label={`${label} ${target}`} onClick={() => void remove(target)} className={BUTTON_TEXT}>{label}</button>
  );

  return (
    <>
      <h1 className="m-0 font-heading text-[26px] font-bold">Lista de espera</h1>
      <p role="status" className={notice === '' ? 'sr-only' : WARNING}>{notice}</p>
      {error !== null && <p role="alert" className={WARNING}>{error}</p>}
      <form onSubmit={(e) => void inviteTyped(e)} noValidate className={CARD}>
        <label htmlFor="invite-email" className={LABEL}>Convidar um e-mail</label>
        <input id="invite-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} />
        <Button type="submit" disabled={busy}>Liberar acesso</Button>
      </form>
      <section aria-labelledby="title-waiting" className={CARD}>
        <h2 id="title-waiting" className={TITLE_SECAO}>Esperando ({waiting.length})</h2>
        {waiting.length === 0 && <p className="m-0">Ninguém esperando agora.</p>}
        <ul className="m-0 flex list-none flex-col p-0">
          {waiting.map((e) => (
            <li key={e.email} className="flex flex-col gap-1 border-t border-line-light py-3">
              <span className="font-bold break-all">{e.email}</span>
              <span className="text-[15px]">Entrou na lista em {day(e.joinedAt)}</span>
              <div className="flex items-center gap-4">
                <button type="button" disabled={busy} aria-label={`Liberar acesso de ${e.email}`} onClick={() => void invite(e.email)} className={BUTTON_CONTORNO}>Liberar acesso</button>
                {removeButton(e.email, 'Tirar da lista')}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="title-invited" className={CARD}>
        <h2 id="title-invited" className={TITLE_SECAO}>Liberados que ainda não entraram ({invited.length})</h2>
        {invited.length === 0 && <p className="m-0">Nenhum convite em aberto.</p>}
        <ul className="m-0 flex list-none flex-col p-0">
          {invited.map((e) => (
            <li key={e.email} className="flex flex-col gap-1 border-t border-line-light py-3">
              <span className="font-bold break-all">{e.email}</span>
              <span className="text-[15px]">Liberado em {day(e.invitedAt as string)}</span>
              <div className="flex items-center gap-4">
                <a href={inviteMailto(e.email)} aria-label={`Avisar ${e.email} por e-mail`} className={BUTTON_CONTORNO}>Avisar por e-mail</a>
                {removeButton(e.email, 'Cancelar convite')}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
