import { cents, formatBrl } from '@dape/core';
import type { Cents, DocumentCheck } from '@dape/core';
import type { BatchView } from '@/server/use-cases/documents/batch-view';
import { CheckIcon, WarningIcon } from '../now/icons';
import { differenceInWords, totalLabel } from './review-wording';

function Row({ label, amount, strong = false }: { label: string; amount: Cents; strong?: boolean }) {
  return (
    <div className={`flex min-h-9 items-center justify-between gap-3 text-base ${strong ? 'border-t border-plum font-bold' : ''}`}>
      <dt>{label}</dt>
      <dd className="m-0 whitespace-nowrap">{formatBrl(amount)}</dd>
    </div>
  );
}

interface Props {
  batch: Pick<BatchView, 'source' | 'statementMonth' | 'documentTotal' | 'carried'>;
  check: DocumentCheck;
  /** How much of the checked lines is of other people. */
  thirdPartySum?: Cents;
}

/** What is checked against what the document says. A difference is said with an icon and words, never by the color alone. */
export function ReviewTotals({ batch, check: { checkedSum, recordedSum, leftOutSum, difference }, thirdPartySum }: Props) {
  const wording = difference === null || difference === 0 ? null : differenceInWords(difference, leftOutSum);
  return (
    <div className="flex flex-col gap-3">
      <dl aria-live="polite" className="m-0">
        <Row label="Soma das linhas marcadas" amount={checkedSum} />
        {thirdPartySum !== undefined && thirdPartySum !== 0 && <div className="pb-1 text-[15px] text-muted">inclui {formatBrl(thirdPartySum)} de outras pessoas</div>}
        {recordedSum !== 0 && <Row label="Repetidas que já estão no app" amount={recordedSum} />}
        {batch.carried !== 0 && <Row label="Saldo da fatura anterior" amount={batch.carried} />}
        {batch.documentTotal !== null && <Row label={totalLabel(batch)} amount={batch.documentTotal} />}
        {wording !== null && <Row label="Diferença" amount={cents(Math.abs(difference as Cents))} strong />}
      </dl>
      {difference === null && <p className="m-0 text-[15px] leading-[1.4] text-muted">{batch.source === 'spreadsheet' ? 'A planilha' : 'O documento'} não traz um total para conferir com a soma.</p>}
      {difference === 0 && <p className="m-0 flex items-center gap-2 text-base"><CheckIcon />As linhas fecham com o total.</p>}
      {wording !== null && (
        <div className="flex gap-3 rounded-2xl bg-sky-2 p-3.5 text-base leading-[1.4]">
          <WarningIcon />
          <p className="m-0"><strong>{wording.title}</strong> {wording.text}</p>
        </div>
      )}
    </div>
  );
}
