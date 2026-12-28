'use client';

import { useState } from 'react';
import { cents, formatBrl } from '@dape/core';
import type { Discrepancy } from '@/server/ports/discrepancies-repository';
import { FormError } from '../first-run/form-field';
import { fullMonth } from '../months';
import { WarningIcon } from '../now/icons';
import { BUTTON_CONTORNO, BUTTON_TEXT } from '../styles';
import { usePost } from '../use-post';

interface Props {
  discrepancies: Discrepancy[];
  onChanged: () => void;
  send: typeof fetch;
}

const amountOf = ({ amount }: Discrepancy): string => formatBrl(cents(Math.abs(amount)));

function whereItIs({ referenceMonth, cardName }: Discrepancy): string {
  if (referenceMonth === null) return 'em um documento que você enviou';
  return `na fatura de ${fullMonth(referenceMonth).toLowerCase()}${cardName === null ? '' : ` (${cardName})`}`;
}

/** Differences found when checking a document. They stay here until the user says they are solved; the app changes nothing on its own. */
export function DiscrepancyList({ discrepancies, onChanged, send }: Props) {
  const [solved, setSolved] = useState<Discrepancy | null>(null);
  const change = usePost(send, onChanged);

  async function setStatus(discrepancy: Discrepancy, status: 'pending' | 'resolved') {
    if (await change.post(`/api/discrepancies/${discrepancy.id}`, { status })) setSolved(status === 'resolved' ? discrepancy : null);
  }

  if (discrepancies.length === 0 && solved === null) return null;
  return (
    <section aria-label="Pendências" className="flex flex-col gap-2.5 pb-4">
      {solved !== null && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 rounded-2xl bg-sky-2 px-3.5 py-1.5">
          <p role="status" className="m-0">Pendência de {amountOf(solved)} resolvida.</p>
          <button type="button" className={BUTTON_TEXT} disabled={change.sending} onClick={() => void setStatus(solved, 'pending')}>Desfazer</button>
        </div>
      )}
      {discrepancies.filter((d) => d.id !== solved?.id).map((d) => (
        <div key={d.id} className="flex gap-3 rounded-2xl bg-sky-2 p-3.5 text-base leading-[1.4]">
          <WarningIcon />
          <div className="flex min-w-0 flex-1 flex-col gap-2.5">
            <p className="m-0 break-words">
              <strong>Pendência de {amountOf(d)}</strong> {whereItIs(d)}. {d.amount > 0 ? 'O documento cobra mais do que está no app.' : 'O app tem mais do que o documento cobra.'}
            </p>
            <button type="button" className={`${BUTTON_CONTORNO} self-start bg-white`} disabled={change.sending} onClick={() => void setStatus(d, 'resolved')}>Já resolvi</button>
          </div>
        </div>
      ))}
      <FormError message={change.error} />
    </section>
  );
}
