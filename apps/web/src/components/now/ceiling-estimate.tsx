import { add } from '@dape/core';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { shortBrl } from '../money';

/** In sight, next to the main number: part of the ceiling is an estimate, so the number is too. */
export function CeilingEstimate({ highlight: { estimatedInCeiling } }: { highlight: StatementHighlight }) {
  const estimated = add(estimatedInCeiling.previousBalance, estimatedInCeiling.otherOutflows);
  if (estimated === 0) return null;
  return <p className="m-0 text-[14px] leading-[1.35] text-muted">Estimativa: o teto já desconta {shortBrl(estimated)} de gastos fora do cartão.</p>;
}
