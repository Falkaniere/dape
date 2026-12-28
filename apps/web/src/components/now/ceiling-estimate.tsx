import type { StatementHighlight } from '@/server/use-cases/get-now';
import { ceilingEstimateInWords } from './wording';

/** In sight, next to the main number: part of the ceiling is an estimate, so the number is too. */
export function CeilingEstimate({ highlight }: { highlight: StatementHighlight }) {
  const words = ceilingEstimateInWords(highlight);
  if (words === null) return null;
  return <p className="m-0 text-[14px] leading-[1.35] text-muted">{words}</p>;
}
