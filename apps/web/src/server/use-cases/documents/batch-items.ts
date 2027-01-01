import { cents, checkDocument, repeatedLines } from '@dape/core';
import type { Cents, CivilDate, DocumentCheck, RegistryMatch } from '@dape/core';
import type { BatchDetails, BatchProposal } from '../../ports/batches-repository';
import type { ProposalData } from '../../validation/transaction-input';
import { suspicionKey } from '../proposals/find-suspicions';
import { matchesForScreen } from '../proposals/registry-question';
import type { RegistryMatchView } from '../proposals/registry-question';
import { duplicateAmount } from '../proposals/statement-plan';

export type PossibleDuplicate =
  | { type: 'same_document' }
  /** The app already has something like it. */
  | { type: 'recorded'; recordedAs: string; similar: { description: string; date: CivilDate } | null };

/** A line of the document as the review screen shows it. */
export interface ItemBatch {
  proposalId: string;
  status: 'pending' | 'needs_data';
  description: string;
  date: CivilDate | null;
  /** What this document charges for it (one installment of a plan). Negative when it is a credit; null when unreadable. */
  amount: Cents | null;
  installment: { number: number; total: number } | null;
  missing: { field: string; question: string }[];
  duplicate: PossibleDuplicate | null;
  /** The registered bill or income it may be: the user has to say before it is recorded. */
  registered: RegistryMatchView | null;
  /** Suggested by the reading; null when it was not clear. */
  category: string | null;
  /** Only a purchase can be someone else's. */
  canBeThirdParty: boolean;
  /** Duplicates and incomplete lines start unchecked. */
  checkedByDefault: boolean;
}

const QUESTIONS: Readonly<Record<string, string>> = {
  amount: 'Qual é o valor?',
  date: 'Em que dia foi?',
  paymentMethod: 'Foi em qual conta ou cartão?',
  reverses_transaction: 'Qual compra você quer estornar?',
};

export function signedAmount(d: ProposalData): Cents | null {
  if (d.amount === null) return null;
  const amount = duplicateAmount(d);
  return d.type === 'income' || d.type === 'reversal' ? cents(-amount) : amount;
}

/** What in the app the line may repeat; null when nothing does. */
function recordedAs(line: BatchProposal): string | null {
  if (!line.hasDuplicateSuspicion) return null;
  return suspicionKey(line.similar?.id ?? line.id, line.data as ProposalData);
}

function repeatedIds(lines: readonly BatchProposal[]): ReadonlySet<string> {
  const repeated = repeatedLines(lines.map((l) => {
    const d = l.data as ProposalData;
    return { date: d.date as CivilDate | null, amount: signedAmount(d), description: d.description, installment: d.documentInstallment };
  }));
  return new Set(lines.filter((_, i) => repeated.has(i)).map((l) => l.id));
}

/** Stored proposals as lines of the review screen. Every number comes from the stored data. `offers`: see `offerRegistry`. */
export function describeBatch(lines: readonly BatchProposal[], offers: ReadonlyMap<string, RegistryMatch> = new Map()): ItemBatch[] {
  const repeated = repeatedIds(lines);
  return lines.map((line): ItemBatch => {
    const d = line.data as ProposalData;
    const complete = line.missingFields.length === 0;
    const recorded = recordedAs(line);
    const similar = line.similar ? { description: line.similar.description, date: line.similar.date } : null;
    const duplicate: PossibleDuplicate | null = recorded !== null ? { type: 'recorded', recordedAs: recorded, similar } : repeated.has(line.id) ? { type: 'same_document' } : null;
    const offer = offers.get(line.id);
    return {
      proposalId: line.id,
      status: complete ? 'pending' : 'needs_data',
      description: d.description,
      date: d.date as CivilDate | null,
      amount: signedAmount(d),
      installment: d.documentInstallment,
      missing: line.missingFields.map((field) => ({ field, question: QUESTIONS[field] ?? 'Falta um dado.' })),
      duplicate,
      registered: offer === undefined ? null : (matchesForScreen([offer])[0] ?? null),
      category: d.category,
      canBeThirdParty: d.type === 'expense',
      checkedByDefault: complete && duplicate === null,
    };
  });
}

/** The same check the screen shows, with the lines that end up in the app: `recorded` plus the ones confirmed before. */
export function checkBatch(details: Pick<BatchDetails, 'documentTotal' | 'carried'>, lines: readonly BatchProposal[], recorded: ReadonlySet<string>): DocumentCheck {
  return checkDocument({
    total: details.documentTotal, carried: details.carried,
    lines: lines.map((l) => ({
      amount: signedAmount(l.data as ProposalData),
      checked: l.status === 'confirmed' || recorded.has(l.id),
      recordedAs: recordedAs(l),
    })),
  });
}
