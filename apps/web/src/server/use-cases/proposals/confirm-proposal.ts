import {
  referenceMonthOf, statementDefaultDates, nationalBankHolidays, generateInstallments,
  formatBrl, formatBrDate, addMonths, lastValidDay, add, hasClosed, statementDepartures,
} from '@dape/core';
import type { Cents, ReferenceMonth, CivilDate, Ppm, RegistryMatch, Snapshot } from '@dape/core';
import type { Tx } from '../../ports/db-transaction-executor';
import type { NewStatement, NewInstallment, NewTransaction, TransactionsRepository } from '../../ports/transactions-repository';
import type { ProposalsRepository } from '../../ports/proposals-repository';
import type { Clock } from '../../ports/clock';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import { findSuspicions } from './find-suspicions';
import { registeredAs } from './registry-question';
import type { RegistryAnswer } from './registry-question';
import { currentStatementMonth, duplicateAmount, installmentsToRecord } from './statement-plan';
import { proposalDataSchema } from '../../validation/transaction-input';
import type { ProposalData } from '../../validation/transaction-input';

export interface ConfirmationDependencies {
  proposals: ProposalsRepository;
  transactions: TransactionsRepository;
  snapshot: ReaderSnapshot;
  clock: Clock;
  ids: () => string;
}

export type ConfirmationResult =
  /** `linked`: the registered bill or income the user said it is. */
  | { type: 'confirmed'; transactionId: string; linked?: RegistryMatch }
  | { type: 'already_confirmed'; transactionId: string }
  | { type: 'not_found' }
  | { type: 'unavailable'; status: string }
  | { type: 'missing_data'; fields: string[] }
  | { type: 'duplicate'; suspicions: string[] }
  /** The projection may already count it: only the user knows. */
  | { type: 'registered'; matches: RegistryMatch[] };

function isReceivable(d: ProposalData): boolean {
  return d.kind === 'receivables';
}

function find<T extends { id: string }>(list: readonly T[], id: string | null): T | undefined {
  return id === null ? undefined : list.find((x) => x.id === id);
}

/** Month of the statement with the printed installment; null when it is not a plan read from a card statement. */
function planMonth(d: ProposalData, s: Snapshot): ReferenceMonth | null {
  const card = d.paymentMethodType === 'card' ? find(s.cards, d.paymentMethodId) : undefined;
  if (!card || d.documentInstallment === null || d.installments <= 1) return null;
  return currentStatementMonth({ date: d.date as CivilDate, card, statements: s.statements, statementMonth: d.statementMonth as ReferenceMonth | null, documentInstallment: d.documentInstallment });
}

/** A plan that a newer statement already recorded in part keeps only what is missing. */
function onlyMissing(d: ProposalData, s: Snapshot): { data: ProposalData; installments: number } {
  const month = planMonth(d, s);
  if (month === null) return { data: d, installments: d.installments };
  const installments = installmentsToRecord(d, month, s);
  const amount = duplicateAmount(d) * installments;
  return { data: { ...d, amount, totalAmount: amount }, installments };
}

/** New installments and statements, all through the core (same rule as `createProposal`). */
function buildInstallments(
  { data: d, installments: count }: { data: ProposalData; installments: number }, transactionId: string, s: Snapshot, ids: () => string,
): { installments: NewInstallment[]; newStatements: NewStatement[] } {
  const amount = d.amount as Cents;
  const date = d.date as CivilDate;
  const rate = d.interestPpm === null ? null : (d.interestPpm as Ppm);
  const holidays = nationalBankHolidays;

  if (d.paymentMethodType === 'card') {
    const card = find(s.cards, d.paymentMethodId);
    if (!card) throw new Error('Proposal card no longer exists');
    const known = s.statements.filter((f) => f.cardId === card.id);
    const plan = d.installments > 1 ? d.documentInstallment : null;
    const first = currentStatementMonth({ date, card, statements: s.statements, statementMonth: d.statementMonth as ReferenceMonth | null, documentInstallment: plan });
    // A statement plan keeps only what is still to be charged, numbered as printed: past statements are settled history.
    const skipped = plan === null ? 0 : plan.number - 1;
    const g = generateInstallments({ total: amount, n: count, rate, firstReferenceMonth: first });
    const newItems = new Map<string, NewStatement>();
    const installments = g.installments.map((p): NewInstallment => {
      const knownItem = known.find((f) => f.referenceMonth === p.referenceMonth);
      let statementId = knownItem?.id ?? null;
      if (statementId === null) {
        const existing = newItems.get(p.referenceMonth);
        if (existing) statementId = existing.id;
        else {
          const dates = statementDefaultDates(p.referenceMonth, card, holidays(Number(p.referenceMonth.slice(0, 4))));
          const newItem: NewStatement = { id: ids(), cardId: card.id, referenceMonth: p.referenceMonth, ...dates };
          newItems.set(p.referenceMonth, newItem);
          statementId = newItem.id;
        }
      }
      return { id: ids(), transactionId, number: p.number + skipped, total: d.installments, amount: p.amount, statementId, dueAt: null, referenceMonth: p.referenceMonth };
    });
    return { installments, newStatements: [...newItems.values()] };
  }

  if (d.installments <= 1) return { installments: [], newStatements: [] };
  const base = referenceMonthOf(date);
  const day = Number(date.slice(8, 10));
  const g = generateInstallments({ total: amount, n: d.installments, rate, firstReferenceMonth: base });
  return {
    installments: g.installments.map((p) => ({
      id: ids(), transactionId, number: p.number, total: p.total, amount: p.amount, statementId: null,
      dueAt: p.number === 1 ? date : lastValidDay(addMonths(base, p.number - 1), day), referenceMonth: p.referenceMonth,
    })),
    newStatements: [],
  };
}

function buildTransaction(d: ProposalData, id: string, proposalId: string, s: Snapshot, duplicateOfId: string | null, linkMonth: ReferenceMonth): NewTransaction {
  const date = d.date as CivilDate;
  const original = find(s.transactions, d.reversedId);
  const isCard = d.paymentMethodType === 'card';
  const comp: ReferenceMonth | null = d.linkType === 'bill' || d.linkType === 'income' ? linkMonth : null;
  return {
    id, type: d.type, amount: d.amount as Cents, totalAmount: (d.totalAmount ?? d.amount) as Cents, date, description: d.description,
    category: d.category,
    accountId: d.type === 'reversal' ? (original?.accountId ?? null) : isCard ? null : d.paymentMethodId,
    cardId: d.type === 'reversal' ? (original?.cardId ?? null) : isCard ? d.paymentMethodId : null,
    destinationAccountId: d.destinationId,
    statementId: d.linkType === 'statement' ? d.linkId : null,
    debtId: d.linkType === 'debt' ? d.linkId : null,
    billId: d.linkType === 'bill' ? d.linkId : null,
    incomeId: d.linkType === 'income' ? d.linkId : null,
    receivableId: d.linkType === 'receivables' ? d.linkId : null,
    referenceMonth: comp, reversedId: d.reversedId, installments: d.installments, interestPpm: d.interestPpm, source: d.source, proposalId,
    documentId: null, duplicateOfId,
  };
}

/**
 * A payment of all that was owed says how much the bank charged. Kept, a purchase recorded later in that statement does not
 * open it again as if it had not been paid. Null for an advance or a part of it.
 */
function totalWhenSettled(payment: NewTransaction, s: Snapshot): { statementId: string; total: Cents } | null {
  const statement = payment.type === 'statement_payment' ? find(s.statements, payment.statementId) : undefined;
  if (!statement || !hasClosed(statement.closesAt, payment.date)) return null;
  const leaves = statementDepartures(s, nationalBankHolidays)(statement.cardId, statement.referenceMonth);
  if (leaves === null || leaves.owed <= 0 || payment.totalAmount < leaves.owed) return null;
  return { statementId: statement.id, total: add(leaves.advance, payment.totalAmount) };
}

/**
 * Confirmation, inside the user transaction ALREADY locked (`app.lock_user()`):
 * `select … for update` on the proposal → if not pending, returns the previous result (idempotent) → revalidates →
 * `detectDuplicates` again (409 without `confirmAnyway`) → inserts transaction, installments and new statements →
 * marks the proposal as confirmed. Sibling `receivables` proposals are confirmed together.
 */
export async function confirmProposal(
  dep: ConfirmationDependencies,
  tx: Tx,
  proposalId: string,
  /** `linkMonth`: the month a bill payment is for, when it is not the one it was paid in. `registry`: the answer to `registered`. */
  options: {
    confirmAnyway: boolean; category?: string | undefined; linkMonth?: ReferenceMonth; registry?: RegistryAnswer | undefined;
    /** Said on the review of a document: the purchase is this person's, who owes it whole. */
    counterpart?: string | undefined;
  },
): Promise<ConfirmationResult> {
  const proposal = await dep.proposals.lock(tx, proposalId);
  if (!proposal) return { type: 'not_found' };
  if (proposal.status === 'confirmed' && proposal.transactionId !== null) return { type: 'already_confirmed', transactionId: proposal.transactionId };
  if (proposal.status !== 'pending') return { type: 'unavailable', status: proposal.status };

  const parse = proposalDataSchema.safeParse(proposal.data);
  if (!parse.success) return { type: 'missing_data', fields: ['data'] };
  // The category is the only thing the person may change on the card without correcting the whole proposal.
  const chosen = parse.data.type === 'expense' ? options.category : undefined;
  const d = chosen === undefined ? parse.data : { ...parse.data, category: chosen };
  if (isReceivable(d)) return { type: 'unavailable', status: 'receivable_follows_purchase' };
  const missing = proposal.missingFields;
  if (missing.length > 0 || d.amount === null || d.date === null) return { type: 'missing_data', fields: missing.length > 0 ? missing : ['amount'] };

  const { snapshot } = await dep.snapshot.load(tx);
  let duplicateOfId: string | null = null;
  {
    const suspicions = findSuspicions(d, snapshot);
    if (suspicions.length > 0) {
      if (!options.confirmAnyway) {
        const texts = suspicions.flatMap((s) => {
          const l = snapshot.transactions.find((x) => x.id === s.transactionId);
          return l ? [`"${l.description}" de ${formatBrl(l.totalAmount)} em ${formatBrDate(l.date)}`] : [];
        });
        return { type: 'duplicate', suspicions: texts };
      }
      duplicateOfId = suspicions[0]?.transactionId ?? null;
    }
  }

  const matches = registeredAs(d, snapshot);
  const { registry } = options;
  const linked = typeof registry === 'object' ? matches.find((m) => m.id === registry.id && m.referenceMonth === registry.referenceMonth) : undefined;
  if (linked === undefined && registry !== 'apart') {
    if (matches.length > 0) return { type: 'registered', matches };
    if (registry !== undefined) return { type: 'unavailable', status: 'registry_changed' };
  }

  const transactionId = dep.ids();
  const toRecord = onlyMissing(d, snapshot);
  const final: ProposalData = linked === undefined ? toRecord.data : { ...toRecord.data, linkId: linked.id, linkType: linked.kind };
  const transaction = buildTransaction(final, transactionId, proposalId, snapshot, duplicateOfId, linked?.referenceMonth ?? options.linkMonth ?? referenceMonthOf(d.date as CivilDate));
  const { installments, newStatements } = buildInstallments(toRecord, transactionId, snapshot, dep.ids);
  await dep.transactions.insert(tx, transaction, installments, newStatements);
  const settledFor = totalWhenSettled(transaction, snapshot);
  if (settledFor !== null) await dep.transactions.setReportedTotal(tx, settledFor.statementId, settledFor.total);
  await dep.proposals.markConfirmed(tx, proposalId, transactionId);

  if (options.counterpart !== undefined && d.type === 'expense') {
    const counterpartId = await dep.transactions.findOrCreateCounterpart(tx, options.counterpart, dep.ids());
    await dep.transactions.insertReceivable(tx, { id: dep.ids(), counterpartId, transactionId, amount: null });
    return { type: 'confirmed', transactionId, ...(linked !== undefined && { linked }) };
  }

  for (const sibling of await dep.proposals.siblingReceivables(tx, proposalId)) {
    const siblingData = proposalDataSchema.parse(sibling.data);
    if (siblingData.nicknameCounterpart === null) continue;
    const counterpartId = await dep.transactions.findOrCreateCounterpart(tx, siblingData.nicknameCounterpart, dep.ids());
    await dep.transactions.insertReceivable(tx, { id: dep.ids(), counterpartId, transactionId, amount: siblingData.amount === null ? null : (siblingData.amount as Cents) });
    await dep.proposals.markConfirmed(tx, sibling.id, transactionId);
  }
  return { type: 'confirmed', transactionId, ...(linked !== undefined && { linked }) };
}
