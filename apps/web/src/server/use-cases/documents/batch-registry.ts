import type { RegistryMatch, Snapshot } from '@dape/core';
import type { BatchProposal } from '../../ports/batches-repository';
import type { ProposalData } from '../../validation/transaction-input';
import { registeredAs } from '../proposals/registry-question';
import type { RegistryAnswer } from '../proposals/registry-question';

/** By line of the document. A line that is not here had no answer. */
export type RegistryAnswers = ReadonlyMap<string, RegistryAnswer>;

const keyOf = ({ id, referenceMonth }: Pick<RegistryMatch, 'id' | 'referenceMonth'>): string => `${id}|${referenceMonth}`;

interface Context {
  answers?: RegistryAnswers;
  /** Lines about to be recorded. The question goes to them before the ones left out. */
  chosen?: ReadonlySet<string>;
}

const NO_ANSWERS: RegistryAnswers = new Map();

/** The lines in the order they get a question: the chosen ones first, and a possible duplicate, which starts unchecked, after the others. */
function byPriority(lines: readonly BatchProposal[], chosen: ReadonlySet<string> | undefined): BatchProposal[] {
  const rank = (l: BatchProposal) => (chosen?.has(l.id) === false ? 2 : 0) + (l.hasDuplicateSuspicion ? 1 : 0);
  return [...lines].sort((a, b) => rank(a) - rank(b));
}

/**
 * The registered bill or income each line may be, to be asked on the review. One month of a registry goes to one line only:
 * the one the user said it is or, without an answer, the first. A line answered `apart` keeps its question and lets the next be asked.
 */
export function offerRegistry(lines: readonly BatchProposal[], s: Snapshot, { answers = NO_ANSWERS, chosen }: Context = {}): ReadonlyMap<string, RegistryMatch> {
  const taken = new Set<string>();
  const offers = new Map<string, RegistryMatch>();
  const offer = (line: BatchProposal, fits: (m: RegistryMatch) => boolean): void => {
    const match = registeredAs(line.data as ProposalData, s).find((m) => !taken.has(keyOf(m)) && fits(m));
    if (match === undefined) return;
    offers.set(line.id, match);
    if (answers.get(line.id) !== 'apart') taken.add(keyOf(match));
  };
  const inOrder = byPriority(lines, chosen);
  for (const line of inOrder.filter((l) => answers.get(l.id) === 'apart')) offer(line, () => true);
  for (const line of inOrder) {
    const answer = answers.get(line.id);
    if (answer !== undefined && answer !== 'apart') offer(line, (m) => keyOf(m) === keyOf(answer));
  }
  for (const line of inOrder.filter((l) => !offers.has(l.id))) offer(line, () => true);
  return offers;
}

/** Whether a line still has a question, or an answer that no longer fits what is registered. */
export function answersToReview(lines: readonly BatchProposal[], s: Snapshot, answers: RegistryAnswers): boolean {
  const offers = offerRegistry(lines, s, { answers });
  return lines.some(({ id }) => {
    const [answer, offer] = [answers.get(id), offers.get(id)];
    if (answer === 'apart') return false;
    return answer === undefined ? offer !== undefined : offer === undefined || keyOf(offer) !== keyOf(answer);
  });
}
