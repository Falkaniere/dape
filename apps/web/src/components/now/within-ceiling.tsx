import { formatBrl } from '@dape/core';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { shortBrl } from '../money';
import { CeilingDetail } from './ceiling-detail';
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
    <div className="flex flex-col gap-5 px-5 pt-2">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 flex flex-col font-heading text-[26px] leading-[1.1] font-bold">
          <span>Ainda cabem</span>{' '}<span className={`leading-none font-extrabold ${amountSize(left)}`}>{left}</span>{' '}<span>{statementNoun(highlight).inIt}</span>
        </h2>
        <p className="m-0 flex items-center gap-1.5 text-[17px] font-bold text-green"><CheckIcon /><span>Dentro do teto</span></p>
        <p className="m-0 text-[17px]">{perDayInWords(highlight)}</p>
      </div>
      <StatementBar highlight={highlight} />
      <CeilingDetail highlight={highlight} />
      <PaceWarning highlight={highlight} />
    </div>
  );
}
