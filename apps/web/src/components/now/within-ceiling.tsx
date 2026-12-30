import type { StatementHighlight } from '@/server/use-cases/get-now';
import { shortBrl } from '../money';
import { CeilingEstimate } from './ceiling-estimate';
import { PaceCard } from './pace-card';
import { StatementBar } from './statement-bar';
import { amountSize, statementNoun } from './wording';

/** Agora while the statement fits (docs/redesign/screens/01-now.png). */
export function WithinCeiling({ highlight }: { highlight: StatementHighlight }) {
  const left = shortBrl(highlight.left);
  return (
    <div className="flex flex-col gap-3.5 px-5">
      <div className="flex flex-col">
        <h2 data-tour="number" className="m-0 flex flex-col font-heading text-[24px] leading-[1.15] xl:text-[30px] font-bold">
          <span>Ainda cabem</span>{' '}<span className={`leading-none font-extrabold ${amountSize(left)}`}>{left}</span>{' '}<span>{statementNoun(highlight).inIt}</span>
        </h2>
        <CeilingEstimate highlight={highlight} />
      </div>
      <PaceCard highlight={highlight} />
      <StatementBar highlight={highlight} />
    </div>
  );
}
