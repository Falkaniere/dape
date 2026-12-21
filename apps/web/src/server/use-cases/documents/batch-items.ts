import { formatBrDate, formatBrl } from '@dape/core';
import type { Cents, CivilDate } from '@dape/core';
import type { BatchProposal } from '../../ports/batches-repository';
import type { ProposalData } from '../../validation/transaction-input';
import { duplicateAmount } from '../proposals/statement-plan';
import type { ItemBatch } from './process-document';

const QUESTIONS: Readonly<Record<string, string>> = {
  amount: 'Qual é o valor?',
  date: 'Em que dia foi?',
  paymentMethod: 'Foi em qual conta ou cartão?',
  reverses_transaction: 'Qual compra você quer estornar?',
};

function summaryOf(d: ProposalData): string {
  const plan = d.documentInstallment;
  return [
    d.amount === null ? null : formatBrl(duplicateAmount(d) as Cents),
    plan === null ? null : `parcela ${plan.number} de ${plan.total}`,
    d.description || null,
    d.date === null ? null : formatBrDate(d.date as CivilDate),
  ].filter((part): part is string => part !== null).join(' · ');
}

/** A stored proposal as a line of the review screen. Every number and date is formatted by code. */
export function describeProposal(line: BatchProposal): ItemBatch {
  const complete = line.missingFields.length === 0;
  return {
    proposalId: line.id,
    status: complete ? 'pending' : 'needs_data',
    summary: summaryOf(line.data as ProposalData),
    effects: [],
    missing: line.missingFields.map((field) => ({ field, question: QUESTIONS[field] ?? 'Falta um dado.' })),
    duplicateSuspicions: line.hasDuplicateSuspicion ? ['Parece com um lançamento que já existe.'] : [],
    checkedByDefault: complete && !line.hasDuplicateSuspicion,
  };
}
