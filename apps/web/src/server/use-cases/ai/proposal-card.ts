import { cents, formatBrl, formatBrDate, civilDate } from '@dape/core';
import type { ConversationProposal } from '../../ports/conversations-repository';
import { proposalDataSchema } from '../../validation/transaction-input';

export interface ProposalCardData {
  id: string;
  messageId: string;
  status: ConversationProposal['status'];
  transactionId: string | null;
  description: string;
  /** "R$ 84,90" (installments: the total amount). `null` when the proposal has no amount yet. */
  amount: string | null;
  installments: number;
  date: string | null;
  paymentMethod: string | null;
}

/** The card is drawn from the proposal stored in the database, never from the AI text. Unreadable data → `null`. */
export function buildProposalCard(p: ConversationProposal, paymentMethodNames: ReadonlyMap<string, string>): ProposalCardData | null {
  const data = proposalDataSchema.safeParse(p.data);
  if (!data.success || data.data.kind !== 'transaction') return null;
  const d = data.data;
  const total = d.totalAmount ?? d.amount;
  return {
    id: p.id,
    messageId: p.messageId,
    status: p.status,
    transactionId: p.transactionId,
    description: d.description,
    amount: total === null ? null : formatBrl(cents(total)),
    installments: d.installments,
    date: d.date === null ? null : formatBrDate(civilDate(d.date)),
    paymentMethod: d.paymentMethodId === null ? null : (paymentMethodNames.get(d.paymentMethodId) ?? null),
  };
}
