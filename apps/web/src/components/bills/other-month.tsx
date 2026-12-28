import type { ReactNode } from 'react';
import type { MonthPayables } from '@dape/core';
import { Folded } from './folded';
import { PaidRows } from './paid-list';
import { otherMonthSummary } from './wording';

interface Props {
  month: MonthPayables;
  when: 'previous' | 'next';
  /** The unpaid items, already drawn. */
  children: ReactNode;
  open?: boolean;
  disabled: boolean;
  onUndo: (transactionId: string, name: string) => void;
}

/** The month before or after, folded: what is unpaid and, below, what was already paid, so it can still be undone. */
export function OtherMonth({ month, when, children, open = false, disabled, onUndo }: Props) {
  const { unpaid, paid } = month;
  if (unpaid.length === 0 && paid.length === 0) return null;
  return (
    <Folded summary={otherMonthSummary(month, when)} open={open}>
      {when === 'previous' && unpaid.some((p) => p.kind === 'bill') && (
        <p className="m-0 pb-3 text-[15px] leading-[1.4] text-muted">As contas de um mês que já passou não entram na projeção. Se já pagou, anote. Se ainda deve, o saldo real vai ficar menor.</p>
      )}
      {children}
      {unpaid.length > 0 && paid.length > 0 && <h2 className="m-0 border-t border-line-light pt-4 pb-2 text-[17px] font-bold">Já pagas</h2>}
      <PaidRows month={month} disabled={disabled} onUndo={onUndo} />
    </Folded>
  );
}
