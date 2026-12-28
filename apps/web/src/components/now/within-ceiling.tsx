import { formatBrl } from '@dape/core';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { shortBrl } from '../money';
import { CeilingDetail } from './ceiling-detail';
import { CeilingEstimate } from './ceiling-estimate';
import { CheckIcon } from './icons';
import { PaceWarning } from './pace-warning';
import { StatementBar } from './statement-bar';
import { amountSize, statementNoun } from './wording';

function perDayInWords({ daysToClose, perDay }: StatementHighlight): string {
  if (daysToClose === 0) return 'A fatura fecha hoje';
  return `${formatBrl(perDay)} por dia até fechar, ${daysToClose === 1 ? 'amanhã' : `em ${daysToClose} dias`}`;
}

/** Agora while the statement fits (docs/redesign/screens/01-now.png). */
export function WithinCeiling({ highlight }: { highlight: StatementHighlight }) {
  const left = shortBrl(highlight.left);
  return (
    <div className="flex flex-col gap-3 px-5">
      <div className="flex flex-col">
        <h2 className="m-0 flex flex-col font-heading text-[26px] leading-[1.1] font-bold">
          <span>Ainda cabem</span>{' '}<span className={`leading-none font-extrabold ${amountSize(left)}`}>{left}</span>{' '}<span>{statementNoun(highlight).inIt}</span>
        </h2>
        <p className="m-0 flex items-center gap-1.5 pt-1 text-base font-bold text-green"><CheckIcon /><span>Dentro do teto</span></p>
        <p className="m-0 pt-0.5 text-base">{perDayInWords(highlight)}</p>
        <CeilingEstimate highlight={highlight} />
      </div>
      <StatementBar highlight={highlight} />
      <CeilingDetail highlight={highlight} />
      <PaceWarning highlight={highlight} />
    </div>
  );
}
