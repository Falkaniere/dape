import { cents, formatBrl, formatBrDate, civilDate, ppm } from '@dape/core';
import type { ConversationProposal } from '../../ports/conversations-repository';
import { proposalDataSchema, UNREAD_FIELDS } from '../../validation/transaction-input';
import type { ProposalData, TransactionDraft } from '../../validation/transaction-input';
import { formatRate } from '../proposals/create-proposal';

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
  /** `null` for the types the manual form does not have. */
  correction: TransactionDraft | null;
}

function buildCorrection(d: ProposalData, missingFields: readonly string[]): TransactionDraft | null {
  if (d.type !== 'expense' && d.type !== 'income') return null;
  return {
    type: d.type,
    // `amount` is what the user typed; `totalAmount` already includes the interest.
    amountText: d.amount === null ? '' : formatBrl(cents(d.amount)).replace(/^R\$\s*/, ''),
    description: d.description,
    dateText: d.date === null ? '' : formatBrDate(civilDate(d.date)),
    paymentMethodId: d.paymentMethodId ?? '',
    installmentsText: d.installments > 1 ? `${d.installments}x` : '',
    interestText: d.interestPpm === null ? '' : formatRate(ppm(d.interestPpm)),
    category: d.category,
    linkId: d.linkId,
    nicknameCounterpart: d.nicknameCounterpart,
    unread: UNREAD_FIELDS.filter((f) => missingFields.includes(f)),
  };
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
    correction: buildCorrection(d, p.missingFields),
  };
}
