import { z } from 'zod';
import { cents, civilDate, monthInWords, referenceMonth, registryMatches } from '@dape/core';
import type { CivilDate, ReferenceMonth, RegistryMatch, Snapshot } from '@dape/core';
import type { ProposalData } from '../../validation/transaction-input';

/** What the user said: it is this month of that bill or income, or something else. */
export type RegistryAnswer = 'apart' | { id: string; referenceMonth: ReferenceMonth };

/** The match as the screens receive and send it back. */
export interface RegistryMatchView {
  kind: RegistryMatch['kind'];
  id: string;
  name: string | null;
  reference_month: ReferenceMonth;
  amount: RegistryMatch['amount'];
  due_at: CivilDate;
}

export const registryAnswerSchema = z.union([
  z.literal('apart'),
  z.strictObject({ id: z.uuid(), reference_month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) })
    .transform((a): RegistryAnswer => ({ id: a.id, referenceMonth: referenceMonth(a.reference_month) })),
]);

/** Shown as it is only by a page opened before the question existed. */
export const REGISTERED_MESSAGE = 'Isso pode ser uma conta ou renda que você já cadastrou. Recarregue a página para responder.';

/** The registered bills or incomes this proposal may be. Nothing to ask when the link was already chosen or the money is not the user's. */
export function registeredAs(d: ProposalData, s: Snapshot): RegistryMatch[] {
  if (d.type !== 'expense' && d.type !== 'income') return [];
  if (d.linkId !== null || d.nicknameCounterpart !== null || d.installments > 1 || d.documentInstallment !== null) return [];
  if (d.amount === null || d.date === null) return [];
  return registryMatches(s, { type: d.type, amount: cents(d.amount), date: civilDate(d.date), description: d.description });
}

export function matchesForScreen(matches: readonly RegistryMatch[]): RegistryMatchView[] {
  return matches.map(({ kind, id, name, referenceMonth: month, amount, dueAt }) => ({ kind, id, name, reference_month: month, amount, due_at: dueAt }));
}

export function linkedInWords({ kind, name, referenceMonth: month }: RegistryMatch): string {
  const [monthName] = monthInWords(month).split(' ');
  if (kind === 'bill') return `É o pagamento de ${name}: a conta de ${monthName} fica paga e não conta duas vezes.`;
  return `É a renda ${name === null ? `de ${monthName} que você cadastrou` : `${name} de ${monthName}`}: não conta duas vezes.`;
}
