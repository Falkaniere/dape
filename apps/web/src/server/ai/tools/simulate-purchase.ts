import { cents, parseDateText, parseInterestText, parseInstallmentsText, parseValueBR, summarySimulation, simulatePurchase as simulateInCore } from '@dape/core';
import type { PurchaseSimulated } from '@dape/core';
import type { Tx } from '../../ports/executor-transactional';
import type { RepositoryPreferences } from '../../ports/repository-preferences';
import type { Clock } from '../../ports/clock';
import type { SnapshotReader } from '../../ports/repository-snapshot';
import { inputError, schemaSimulatePurchase, resultOk } from './definitions';
import type { ResultTool } from './definitions';

export interface SimulationDependencies {
  snapshot: SnapshotReader;
  preferences: Pick<RepositoryPreferences, 'load'>;
  clock: Clock;
}

type Missing = { field: string; question: string };

/** Hypothetical purchase: loads, computes in the core and answers. There is no write in this dependency. */
export async function simulatePurchase(dep: SimulationDependencies, tx: Tx, inputRaw: unknown): Promise<ResultTool> {
  const input = schemaSimulatePurchase.safeParse(inputRaw);
  if (!input.success) return inputError('simulate_purchase');
  const e = input.data;
  const today = dep.clock.today();
  const { snapshot } = await dep.snapshot.load(tx);
  const missing: Missing[] = [];

  const value = parseValueBR(e.value_text);
  if (!value.ok) missing.push({ field: 'value_text', question: 'Qual é o valor exato? Use algo como 84,90.' });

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
  const account = snapshot.accounts.find((c) => c.id === e.method_id);
  const card = snapshot.cards.find((c) => c.id === e.method_id);
  const method: PurchaseSimulated['method'] | null = card ? { cardId: card.id } : account ? { accountId: account.id } : null;
  if (method === null) missing.push({ field: 'method_id', question: 'Em qual conta ou cartão? Use list_accounts para achar o id.' });

  if (missing.length > 0 || !value.ok || method === null) return resultOk({ summary: 'Faltam dados para simular.', missing });

  const prefs = await dep.preferences.load(tx);
  const result = simulateInCore(
    snapshot,
    today,
    { spendingDaily: cents(prefs.spendingDaily), strategySurplus: prefs.strategySurplus },
    { value: value.value, nInstallments, rate, method, date },
  );
  return resultOk({ summary: summarySimulation(result, today).text, missing: [] });
}
