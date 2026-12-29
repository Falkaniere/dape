'use client';

import Link from 'next/link';
import type { FirstRunAccount } from '@/server/use-cases/first-run/get-first-run';
import { Folded } from '../bills/folded';
import { BUTTON_TEXT, FOLDED_CARD } from '../styles';
import { CardForm } from './card-form';
import { FormError } from './form-field';
import { useRegistration } from './use-registration';

interface Props {
  accounts: FirstRunAccount[];
  hasCard: boolean;
  onNext: () => void;
  onChange: () => void;
  send: typeof fetch;
}

function SendStatement() {
  return (
    <Link href="/first-run/statement" className="flex items-center gap-4 rounded-2xl border-2 border-plum bg-white px-4 py-4 text-plum no-underline">
      <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-full bg-accent">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.4 3.4 0 0 1 5 5l-8.5 8.5a1.7 1.7 0 0 1-2.5-2.5L14.5 7.5" />
        </svg>
      </span>
      <span className="flex flex-col"><strong className="text-[17px]">Enviar a última fatura</strong>{' '}<span className="text-[14px] leading-[1.3] text-muted">PDF ou foto. Eu leio as datas e você confere.</span></span>
    </Link>
  );
}

function OrFill() {
  return (
    <p className="m-0 flex items-center gap-3 text-[14px] text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">ou preencha</p>
  );
}

/** The card, read from its last statement or typed (docs/redesign/screens/10a-first-run-card.png). Who uses none says so and is not asked again. */
export function CardStep({ accounts, hasCard, onNext, onChange, send }: Props) {
  const { register, sending, error } = useRegistration(send);

  async function declareNoCard() {
    const r = await register('/api/first-run/no-card', {});
    if (r.ok) onNext();
  }

  if (hasCard) {
    return (
      <>
        <SendStatement />
        <div className={FOLDED_CARD}>
          <Folded summary="Adicionar outro cartão"><div className="pb-4 font-normal"><CardForm accounts={accounts} suggestName={false} action="Salvar cartão" onSaved={onChange} send={send} /></div></Folded>
        </div>
      </>
    );
  }
  return (
    <>
      <SendStatement />
      <OrFill />
      <CardForm accounts={accounts} action="Continuar" onSaved={() => { onChange(); onNext(); }} send={send} />
      <FormError message={error} />
      <button type="button" className={`${BUTTON_TEXT} !self-center`} disabled={sending} onClick={() => void declareNoCard()}>Não uso cartão de crédito</button>
    </>
  );
}
