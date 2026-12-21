import {
  periodOf, invoiceDatesDefault, detectDuplicates, purchaseInvoice, holidaysBankingNational, generateInstallments,
  formatBR, formatDateBR, addMonths, lastDayValid,
} from '@dape/core';
import type { Cents, Period, DateCivil, Ppm, Snapshot } from '@dape/core';
import type { Tx } from '../../ports/executor-transactional';
import type { NewInvoice, NewInstallment, NewEntry, RepositoryEntries } from '../../ports/repository-entries';
import type { RepositoryProposals } from '../../ports/repository-proposals';
import type { Clock } from '../../ports/clock';
import type { SnapshotReader } from '../../ports/repository-snapshot';
import { schemaDataProposal } from '../../validation/input-entry';
import type { DataProposal } from '../../validation/input-entry';

export interface ConfirmationDependencies {
  proposals: RepositoryProposals;
  entries: RepositoryEntries;
  snapshot: SnapshotReader;
  clock: Clock;
  ids: () => string;
}

export type ResultConfirmation =
  | { type: 'confirmed'; entryId: string }
  | { type: 'already_confirmed'; entryId: string }
  | { type: 'not_found' }
  | { type: 'unavailable'; status: string }
  | { type: 'missing_data'; fields: string[] }
  | { type: 'duplicate'; suspicious: string[] };

function andReceivable(d: DataProposal): boolean {
  return d.kind === 'receivable';
}

function find<T extends { id: string }>(list: readonly T[], id: string | null): T | undefined {
  return id === null ? undefined : list.find((x) => x.id === id);
}

/** New installments and invoices, all through the core (same rule as `createProposal`). */
function buildInstallments(
  d: DataProposal, entryId: string, s: Snapshot, ids: () => string,
): { installments: NewInstallment[]; invoicesNew: NewInvoice[] } {
  const value = d.value as Cents;
  const date = d.date as DateCivil;
  const rate = d.interestPpm === null ? null : (d.interestPpm as Ppm);
  const holidays = holidaysBankingNational;

  if (d.methodType === 'card') {
    const card = find(s.cards, d.methodId);
    if (!card) throw new Error('The proposal card no longer exists');
    const known = s.invoices.filter((f) => f.cardId === card.id);
    const first = purchaseInvoice(date, card, known, holidays);
    const g = generateInstallments({ total: value, n: d.installments, rate, firstPeriod: first.period });
    const newInvoices = new Map<string, NewInvoice>();
    const installments = g.installments.map((p): NewInstallment => {
      const knownInvoice = known.find((f) => f.period === p.period);
      let invoiceId = knownInvoice?.id ?? null;
      if (invoiceId === null) {
        const existing = newInvoices.get(p.period);
        if (existing) invoiceId = existing.id;
        else {
          const dates = invoiceDatesDefault(p.period, card, holidays(Number(p.period.slice(0, 4))));
          const created: NewInvoice = { id: ids(), cardId: card.id, period: p.period, ...dates };
          newInvoices.set(p.period, created);
          invoiceId = created.id;
        }
      }
      return { id: ids(), entryId, number: p.number, total: p.total, value: p.value, invoiceId, dueAt: null, period: p.period };
    });
    return { installments, invoicesNew: [...newInvoices.values()] };
  }

  if (d.installments <= 1) return { installments: [], invoicesNew: [] };
  const base = periodOf(date);
  const day = Number(date.slice(8, 10));
  const g = generateInstallments({ total: value, n: d.installments, rate, firstPeriod: base });
  return {
    installments: g.installments.map((p) => ({
      id: ids(), entryId, number: p.number, total: p.total, value: p.value, invoiceId: null,
      dueAt: p.number === 1 ? date : lastDayValid(addMonths(base, p.number - 1), day), period: p.period,
    })),
    invoicesNew: [],
  };
}

function buildEntry(d: DataProposal, id: string, proposalId: string, s: Snapshot, idDuplicate: string | null): NewEntry {
  const date = d.date as DateCivil;
  const original = find(s.entries, d.reversesId);
  const isCard = d.methodType === 'card';
  const comp: Period | null = d.linkType === 'commitment' || d.linkType === 'income' ? periodOf(date) : null;
  return {
    id, type: d.type, value: d.value as Cents, valueTotal: (d.valueTotal ?? d.value) as Cents, date, description: d.description,
    category: d.category,
    accountId: d.type === 'reversal' ? (original?.accountId ?? null) : isCard ? null : d.methodId,
    cardId: d.type === 'reversal' ? (original?.cardId ?? null) : isCard ? d.methodId : null,
    accountDestinationId: d.destinationId,
    invoiceId: d.linkType === 'invoice' ? d.linkId : null,
    debtId: d.linkType === 'debt' ? d.linkId : null,
    commitmentId: d.linkType === 'commitment' ? d.linkId : null,
    incomeId: d.linkType === 'income' ? d.linkId : null,
    period: comp, reversesId: d.reversesId, installments: d.installments, interestPpm: d.interestPpm, source: d.source, proposalId,
    documentId: null, idDuplicate,
  };
}

/**
 * Confirmation, inside the user's ALREADY locked transaction (`app.lock_user()`):
 * `select … for update` on the proposal → if it is not pending, returns the previous result (idempotent) → revalidates →
 * `detectDuplicates` again (409 without `confirmAnyway`) → inserts entry, installments and new invoices →
 * marks the proposal as confirmed. Sibling `receivable` proposals are confirmed together.
 */
export async function confirmProposal(
  dep: ConfirmationDependencies,
  tx: Tx,
  proposalId: string,
  options: { confirmAnyway: boolean },
): Promise<ResultConfirmation> {
  const proposal = await dep.proposals.block(tx, proposalId);
  if (!proposal) return { type: 'not_found' };
  if (proposal.status === 'confirmed' && proposal.entryId !== null) return { type: 'already_confirmed', entryId: proposal.entryId };
  if (proposal.status !== 'pending') return { type: 'unavailable', status: proposal.status };

  const parse = schemaDataProposal.safeParse(proposal.data);
  if (!parse.success) return { type: 'missing_data', fields: ['data'] };
  const d = parse.data;
  if (andReceivable(d)) return { type: 'unavailable', status: 'receivable_acompanha_a_purchase' };
  const missing = proposal.fieldsMissing;
  if (missing.length > 0 || d.value === null || d.date === null) return { type: 'missing_data', fields: missing.length > 0 ? missing : ['value'] };

  const { snapshot } = await dep.snapshot.load(tx);
  let idDuplicate: string | null = null;
  if ((d.type === 'expense' || d.type === 'revenue') && d.methodId !== null && (d.installments === 1 || d.documentInstallment !== null)) {
    const suspicious = detectDuplicates(
      {
        value: (d.valueTotal ?? d.value) as Cents, date: d.date as DateCivil, accountId: d.methodType === 'account' ? d.methodId : null,
        cardId: d.methodType === 'card' ? d.methodId : null, source: d.source, idExternal: null, installment: d.documentInstallment,
      },
      snapshot.entries, snapshot.installments,
    );
    if (suspicious.length > 0) {
      if (!options.confirmAnyway) {
        const text = suspicious.flatMap((s) => {
          const l = snapshot.entries.find((x) => x.id === s.entryId);
          return l ? [`"${l.description}" de ${formatBR(l.valueTotal)} em ${formatDateBR(l.date)}`] : [];
        });
        return { type: 'duplicate', suspicious: text };
      }
      idDuplicate = suspicious[0]?.entryId ?? null;
    }
  }

  const entryId = dep.ids();
  const entry = buildEntry(d, entryId, proposalId, snapshot, idDuplicate);
  const { installments, invoicesNew } = buildInstallments(d, entryId, snapshot, dep.ids);
  await dep.entries.insert(tx, entry, installments, invoicesNew);
  await dep.proposals.markConfirmed(tx, proposalId, entryId);

  for (const sibling of await dep.proposals.siblingsReceivable(tx, proposalId)) {
    const dataSibling = schemaDataProposal.parse(sibling.data);
    if (dataSibling.counterpartyNickname === null) continue;
    const counterpartyId = await dep.entries.findOrCreateCounterparty(tx, dataSibling.counterpartyNickname, dep.ids());
    await dep.entries.insertReceivable(tx, { id: dep.ids(), counterpartyId, entryId, value: dataSibling.value === null ? null : (dataSibling.value as Cents) });
    await dep.proposals.markConfirmed(tx, sibling.id, entryId);
  }
  return { type: 'confirmed', entryId };
}
