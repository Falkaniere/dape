import { cents, formatBrl, formatBrDate, civilDate, ppm, formatRate } from '@dape/core';
import type { CivilDate, ExpensePreview } from '@dape/core';
import type { ConversationProposal } from '../../ports/conversations-repository';
import { proposalDataSchema, UNREAD_FIELDS } from '../../validation/transaction-input';
import type { ProposalData, TransactionDraft } from '../../validation/transaction-input';
import { balanceNote } from '../proposals/balance-note';
import { buildProposalPreview } from './proposal-preview';
import type { PreviewContext } from './proposal-preview';

export interface ProposalCardData {
  id: string;
  messageId: string;
  status: ConversationProposal['status'];
  transactionId: string | null;
  description: string;
  /** "R$ 84,90" (installments: the total amount). `null` when the proposal has no amount yet. */
  amount: string | null;
  installments: number;
  date: CivilDate | null;
  isToday: boolean;
  paymentMethod: { name: string; type: 'account' | 'card' } | null;
  category: string | null;
  /** Bought for someone else. */
  counterpart: string | null;
  /** Only while it can still be confirmed. */
  preview: ExpensePreview | null;
  /** Why the balance will stay the same, while it can still be confirmed. */
  balanceNote: string | null;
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
export function buildProposalCard(p: ConversationProposal, paymentMethodNames: ReadonlyMap<string, string>, context: PreviewContext): ProposalCardData | null {
  const data = proposalDataSchema.safeParse(p.data);
  if (!data.success || data.data.kind !== 'transaction') return null;
  const d = data.data;
  const total = d.totalAmount ?? d.amount;
  const name = d.paymentMethodId === null ? undefined : paymentMethodNames.get(d.paymentMethodId);
  return {
    id: p.id,
    messageId: p.messageId,
    status: p.status,
    transactionId: p.transactionId,
    description: d.description,
    amount: total === null ? null : formatBrl(cents(total)),
    installments: d.installments,
    date: d.date === null ? null : civilDate(d.date),
    isToday: d.date === context.today,
    paymentMethod: name === undefined || d.paymentMethodType === null ? null : { name, type: d.paymentMethodType },
    category: d.type === 'expense' ? d.category : null,
    counterpart: d.nicknameCounterpart,
    preview: p.status === 'pending' ? buildProposalPreview(d, context) : null,
    balanceNote: p.status === 'pending' ? balanceNote(d, context.snapshot, context.today) : null,
    correction: buildCorrection(d, p.missingFields),
  };
}
