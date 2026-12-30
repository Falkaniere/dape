import type { RegistryMatch, Snapshot } from '@dape/core';
import type { BatchProposal } from '../../ports/batches-repository';
import type { ProposalData } from '../../validation/transaction-input';
import { registeredAs } from '../proposals/registry-question';
import type { RegistryAnswer } from '../proposals/registry-question';

/** By line of the document. A line that is not here had no answer. */
export type RegistryAnswers = ReadonlyMap<string, RegistryAnswer>;

const keyOf = ({ id, referenceMonth }: Pick<RegistryMatch, 'id' | 'referenceMonth'>): string => `${id}|${referenceMonth}`;

/**
 * The registered bill or income each line may be, to be asked on the review. One month of a registry goes to one line only,
 * and a possible duplicate, which starts unchecked, takes only what the others leave.
 */
export function offerRegistry(lines: readonly BatchProposal[], s: Snapshot): ReadonlyMap<string, RegistryMatch> {
  const taken = new Set<string>();
  const offers = new Map<string, RegistryMatch>();
  const inOrder = [...lines.filter((l) => !l.hasDuplicateSuspicion), ...lines.filter((l) => l.hasDuplicateSuspicion)];
  for (const line of inOrder) {
    const match = registeredAs(line.data as ProposalData, s).find((m) => !taken.has(keyOf(m)));
    if (match === undefined) continue;
    taken.add(keyOf(match));
    offers.set(line.id, match);
  }
  return offers;
}

/** Whether a line still has a question, or an answer that no longer fits what is registered. */
export function answersToReview(lines: readonly BatchProposal[], s: Snapshot, answers: RegistryAnswers): boolean {
  const offers = offerRegistry(lines, s);
  const taken = new Set<string>();
  return lines.some((line) => {
    const answer = answers.get(line.id);
    if (answer === undefined) return offers.has(line.id);
    if (answer === 'apart') return false;
    const fits = !taken.has(keyOf(answer)) && registeredAs(line.data as ProposalData, s).some((m) => keyOf(m) === keyOf(answer));
    taken.add(keyOf(answer));
    return !fits;
  });
}
