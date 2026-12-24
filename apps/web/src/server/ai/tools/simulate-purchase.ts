import { cents, parseDateText, parseInterestText, parseInstallmentsText, parseBrlAmount, simulationSummary, simulatePurchase as simulateInCore } from '@dape/core';
import type { SimulatedPurchase } from '@dape/core';
import type { Tx } from '../../ports/db-transaction-executor';
import type { PreferencesRepository } from '../../ports/preferences-repository';
import type { Clock } from '../../ports/clock';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import { inputError, simulatePurchaseSchema, resultOk } from './definitions';
import type { ToolResult } from './definitions';

export interface SimulationDependencies {
  snapshot: ReaderSnapshot;
  preferences: Pick<PreferencesRepository, 'load'>;
  clock: Clock;
}

type Missing = { field: string; question: string };

/** Hypothetical purchase: loads, computes in the core and answers. This dependency has no write path. */
export async function simulatePurchase(dep: SimulationDependencies, tx: Tx, rawInput: unknown): Promise<ToolResult> {
  const input = simulatePurchaseSchema.safeParse(rawInput);
  if (!input.success) return inputError('simulate_purchase');
  const e = input.data;
  const today = dep.clock.today();
  const { snapshot } = await dep.snapshot.load(tx);
  const missing: Missing[] = [];

  const amount = parseBrlAmount(e.amount_text);
  if (!amount.ok) missing.push({ field: 'amount_text', question: 'Qual é o valor exato? Use algo como 84,90.' });

  let nInstallments = 1;
  if (e.installments_text !== null) {
    const p = parseInstallmentsText(e.installments_text);
    if (p.ok) nInstallments = p.value;
    else missing.push({ field: 'installments_text', question: 'Em quantas parcelas?' });
  }

  let rate = null;
  if (e.interest_text !== null) {
    const j = parseInterestText(e.interest_text);
    if (j.ok) rate = j.value;
    else missing.push({ field: 'interest_text', question: 'Qual é a taxa de juros ao mês?' });
  }

  let date = today;
  if (e.date_text !== null) {
    const d = parseDateText(e.date_text, today, 'future');
    if (d.ok) date = d.value;
    else missing.push({ field: 'date_text', question: 'Em que dia seria a compra?' });
  }

  // A nonexistent id and another user's id are indistinguishable: the snapshot only brings the user's own data.
  const account = snapshot.accounts.find((c) => c.id === e.payment_method_id);
  const card = snapshot.cards.find((c) => c.id === e.payment_method_id);
  const paymentMethod: SimulatedPurchase['paymentMethod'] | null = card ? { cardId: card.id } : account ? { accountId: account.id } : null;
  if (paymentMethod === null) missing.push({ field: 'payment_method_id', question: 'Em qual conta ou cartão? Use listar_contas para achar o id.' });

  if (missing.length > 0 || !amount.ok || paymentMethod === null) return resultOk({ summary: 'Faltam dados para simular.', missing });

  const prefs = await dep.preferences.load(tx);
  const result = simulateInCore(
    snapshot,
    today,
    { dailySpending: cents(prefs.dailySpending), surplusStrategy: prefs.surplusStrategy },
    { amount: amount.value, nInstallments, rate, paymentMethod, date },
  );
  const answer = resultOk({ summary: simulationSummary(result, today).text, missing: [] });
  if (!result.ok) return answer;
  const { before, after } = result.value;
  return { ...answer, simulation: { exitBefore: before.exitMonth, exitAfter: after.exitMonth, shortfall: after.firstShortfall } };
}
