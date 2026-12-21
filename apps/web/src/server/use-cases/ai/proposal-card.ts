import { cents, formatBR, formatDateBR, dateCivil } from '@dape/core';
import type { ChatProposal } from '../../ports/repository-chats';
import { schemaDataProposal } from '../../validation/input-entry';

export interface ProposalCard {
  id: string;
  messageId: string;
  status: ChatProposal['status'];
  entryId: string | null;
  description: string;
  /** "R$ 84,90" (installments: the total amount). `null` when the proposal does not have a value yet. */
  value: string | null;
  installments: number;
  date: string | null;
  method: string | null;
}

/** The card is drawn from the proposal saved in the database, never from the AI's text. Unreadable data → `null`. */
export function proposalCard(p: ChatProposal, methodsNames: ReadonlyMap<string, string>): ProposalCard | null {
  const data = schemaDataProposal.safeParse(p.data);
  if (!data.success || data.data.kind !== 'entry') return null;
  const d = data.data;
  const total = d.valueTotal ?? d.value;
  return {
    id: p.id,
    messageId: p.messageId,
    status: p.status,
    entryId: p.entryId,
    description: d.description,
    value: total === null ? null : formatBR(cents(total)),
    installments: d.installments,
    date: d.date === null ? null : formatDateBR(dateCivil(d.date)),
    method: d.methodId === null ? null : (methodsNames.get(d.methodId) ?? null),
  };
}
