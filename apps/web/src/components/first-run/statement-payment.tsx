'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { requestJson } from '../../client/request-json';
import { BUTTON_CONTORNO } from '../styles';
import { FormError } from './form-field';

const DONE: Readonly<Record<string, string>> = {
  paid: 'Anotei o pagamento dessa fatura.',
  scheduled: 'Anotei o pagamento para o dia que você escolheu.',
  nothing_to_pay: 'Não encontrei valor em aberto nessa fatura. Se precisar, anote o pagamento em Contas.',
};

/** Records the answer about the payment as soon as the lines are confirmed; a failure can be tried again. */
export function StatementPayment({ batchId, payOn, send }: { batchId: string; payOn: string | null; send: typeof fetch }) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const record = useCallback(async () => {
    setError(null);
    const r = await requestJson<{ type: string }>(send, `/api/batches/${batchId}/paid`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payOn === null ? {} : { pay_on: payOn }),
    });
    if (r.ok) setMessage(DONE[r.body.type ?? ''] ?? null);
    else setError(r.body.error?.message ?? 'Não deu para anotar o pagamento agora.');
  }, [batchId, payOn, send]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void record();
  }, [record]);

  return (
    <>
      {message !== null && <p role="status" className="m-0">{message}</p>}
      <FormError message={error} />
      {error !== null && <button type="button" className={BUTTON_CONTORNO} onClick={() => void record()}>Tentar anotar de novo</button>}
    </>
  );
}
