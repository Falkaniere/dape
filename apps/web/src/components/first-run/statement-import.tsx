'use client';

import Link from 'next/link';
import { useState } from 'react';
import { requestJson } from '../../client/request-json';
import { BatchReview } from '../documents/batch-review';
import type { BatchForReview } from '../documents/batch-review';
import { FileSelector } from '../documents/file-selector';
import { BUTTON_CONTORNO, CARD } from '../styles';
import { StatementCardStep } from './statement-card-step';
import type { CardDraft, NamedRecord } from './statement-card-step';
import { StatementPaidStep } from './statement-paid-step';
import { StatementPayment } from './statement-payment';

type Batch = BatchForReview & { card?: CardDraft | null };
type ProcessResponse = ({ type: 'batch' } & Batch) | { type: 'failure'; text: string } | { type: 'not_found' } | { error: { message: string } };

interface Props {
  today: string;
  accounts: NamedRecord[];
  cards: NamedRecord[];
  pending: BatchForReview | null;
  /** Where the first access goes on, with or without the statement. */
  next: { href: string; label: string };
  send?: typeof fetch;
}

const needsCard = (batch: Batch): boolean => batch.items.some((i) => i.missing.some((m) => m.field === 'paymentMethod'));

/** Latest card statement → card → review → "already paid?". Optional: the projection works without it. */
export function StatementImport({ today, accounts, cards, pending, next, send = (...a) => fetch(...a) }: Props) {
  const [batch, setBatch] = useState<Batch | null>(pending);
  const [reading, setReading] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [answer, setAnswer] = useState<{ payOn: string | null } | null>(null);
  const [sender] = useState(() => send);

  async function read(documentId: string) {
    setReading(true);
    setFailure(null);
    const r = await requestJson(send, `/api/documents/${documentId}/process`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payment_method_id: null }) });
    const json = r.body as ProcessResponse;
    setReading(false);
    if ('error' in json) setFailure(json.error.message);
    else if (json.type === 'batch' && json.card === null) setFailure('Isso não parece uma fatura de cartão. Para outros documentos, use a Conversa.');
    else if (json.type === 'batch') setBatch(json);
    else setFailure(json.type === 'failure' ? json.text : 'Não encontrei esse arquivo.');
  }

  return (
    <div className="flex flex-col gap-4">
      {batch === null && <div className={CARD}><FileSelector spreadsheets={false} send={send} onSend={(id) => void read(id)} /></div>}
      {reading && <p role="status" className="m-0">Lendo a fatura…</p>}
      {failure !== null && <p role="alert" className="m-0 rounded-xl bg-white px-4 py-3">{failure}</p>}
      {batch !== null && needsCard(batch) && (
        <StatementCardStep
          batchId={batch.batchId} draft={batch.card ?? null} accounts={accounts} cards={cards} send={send}
          onAssign={(items) => setBatch({ ...batch, items })}
        />
      )}
      {batch !== null && !needsCard(batch) && answer === null && <StatementPaidStep today={today} onAnswer={(payOn) => setAnswer({ payOn })} />}
      {batch !== null && !needsCard(batch) && answer !== null && <BatchReview batch={batch} send={send} onDecide={(r) => setConfirmed(r.confirmed > 0)} />}
      {batch !== null && answer !== null && confirmed && <StatementPayment batchId={batch.batchId} payOn={answer.payOn} send={sender} />}
      <Link href={batch === null ? '/first-run?step=card' : next.href} className={confirmed ? `${BUTTON_CONTORNO} h-12 font-bold` : `${BUTTON_CONTORNO} h-12`}>{batch === null ? 'Agora não' : next.label}</Link>
    </div>
  );
}

