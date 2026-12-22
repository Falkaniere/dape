'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '../button';
import { BUTTON_CONTORNO, CARD, TITLE_SECAO } from '../styles';
import { FormField } from './form-field';

/** `null` = already paid; otherwise the day it will be paid. Asked before the review, so it is never skipped. */
export function StatementPaidStep({ onAnswer }: { onAnswer: (payOn: string | null) => void }) {
  const [unpaid, setUnpaid] = useState(false);
  const [payOn, setPayOn] = useState('');

  function submit(e: FormEvent) {
    e.preventDefault();
    if (payOn !== '') onAnswer(payOn);
  }

  return (
    <section aria-labelledby="title-paid" className={CARD}>
      <h2 id="title-paid" className={TITLE_SECAO}>Essa fatura já foi paga?</h2>
      <Button type="button" className="h-12" onClick={() => onAnswer(null)}>Já paguei</Button>
      <button type="button" className={BUTTON_CONTORNO} onClick={() => setUnpaid(true)}>Ainda não</button>
      {unpaid && (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <FormField id="statement-pay-on" label="Quando você vai pagar?" type="date" value={payOn} onChange={(e) => setPayOn(e.target.value)} />
          <Button type="submit" className="h-12">Continuar</Button>
        </form>
      )}
    </section>
  );
}
