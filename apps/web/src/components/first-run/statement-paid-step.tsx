'use client';

import { useState } from 'react';
import { requestJson } from '../../client/request-json';
import { Button } from '../button';
import { BUTTON_CONTORNO, CARD, TITLE_SECAO } from '../styles';
import { FormError } from './form-field';

/** A statement already paid is already out of today's balance: without this it would be subtracted twice. */
export function StatementPaidStep({ batchId, send }: { batchId: string; send: typeof fetch }) {
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function paid() {
    setBusy(true);
    setError(null);
    const r = await requestJson<{ type: string }>(send, `/api/batches/${batchId}/paid`, { method: 'POST' });
    setBusy(false);
    if (!r.ok) setError(r.body.error?.message ?? 'Não deu para anotar agora.');
    else setAnswer(r.body.type === 'paid' ? 'Anotei o pagamento dessa fatura.' : 'Não encontrei valor em aberto nessa fatura. Se precisar, anote o pagamento em Contas.');
  }

  if (answer !== null) return <p role="status" className="m-0">{answer}</p>;
  return (
    <section aria-labelledby="title-paid" className={CARD}>
      <h2 id="title-paid" className={TITLE_SECAO}>Essa fatura já foi paga?</h2>
      <Button type="button" className="h-12" disabled={busy} onClick={() => void paid()}>Já paguei</Button>
      <button type="button" className={BUTTON_CONTORNO} onClick={() => setAnswer('Ela entra no mapa no dia do vencimento.')}>Ainda não</button>
      <FormError message={error} />
    </section>
  );
}
