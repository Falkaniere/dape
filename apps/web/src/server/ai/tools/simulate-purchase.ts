import { OUTLOOK_MONTHS, comparePurchase, paceEstimates, parseDateText, parseInterestText, parseInstallmentsText, parseBrlAmount } from '@dape/core';
import type { Ppm, PurchaseIdea, Snapshot } from '@dape/core';
import { purchaseText } from '@/components/chat/purchase-wording';
import { MISSING_LABEL } from '@/components/outlook/wording';
import type { Tx } from '../../ports/db-transaction-executor';
import type { Clock } from '../../ports/clock';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import { getOutlook } from '../../use-cases/get-outlook';
import { inputError, simulatePurchaseSchema, resultOk } from './definitions';
import type { ToolResult } from './definitions';

export interface SimulationDependencies {
  snapshot: ReaderSnapshot;
  clock: Clock;
}

type Missing = { field: string; question: string };

/** Shown as an example when the user did not say how many installments. */
const EXAMPLE_INSTALLMENTS = 10;

interface PurchaseMethod {
  method: PurchaseIdea['paymentMethod'];
  paidWith: 'card' | 'account';
  /** The account the money leaves. */
  accountId: string;
}

/** The one the user named or, without a name, the only card. A nonexistent id and another user's id are indistinguishable. */
function paymentMethodOf(s: Snapshot, id: string | null): PurchaseMethod | null {
  const active = s.cards.filter((c) => !c.archived);
  const card = id === null ? (active.length === 1 ? active[0] : undefined) : s.cards.find((c) => c.id === id);
  if (card) return { method: { cardId: card.id }, paidWith: 'card', accountId: card.paymentAccountId };
  const account = s.accounts.find((a) => a.id === id);
  return account ? { method: { accountId: account.id }, paidWith: 'account', accountId: account.id } : null;
}

/** Hypothetical purchase: loads, compares in the core and answers. This dependency has no write path. */
export async function simulatePurchase(dep: SimulationDependencies, tx: Tx, rawInput: unknown): Promise<ToolResult> {
  const input = simulatePurchaseSchema.safeParse(rawInput);
  if (!input.success) return inputError('simulate_purchase');
  const e = input.data;
  const today = dep.clock.today();
  const { snapshot } = await dep.snapshot.load(tx);
  const missing: Missing[] = [];

  const amount = parseBrlAmount(e.amount_text);
  if (!amount.ok) missing.push({ field: 'amount_text', question: 'Qual é o valor exato? Use algo como 84,90.' });

  let nInstallments: number | null = null;
  if (e.installments_text !== null) {
    const p = parseInstallmentsText(e.installments_text);
    if (p.ok) nInstallments = p.value;
    else missing.push({ field: 'installments_text', question: 'Em quantas parcelas?' });
  }

  let rate: Ppm | null = null;
  if (e.interest_text !== null) {
    const j = parseInterestText(e.interest_text);
    if (j.ok) rate = j.value;
    else missing.push({ field: 'interest_text', question: 'Qual é a taxa de juros ao mês?' });
  }

  let laterDate: PurchaseIdea['laterDate'] = null;
  if (e.date_text !== null) {
    const d = parseDateText(e.date_text, today, 'future');
    if (d.ok && d.value >= today) laterDate = d.value;
    else if (d.ok) missing.push({ field: 'date_text', question: 'Essa data já passou. Em que dia seria a compra?' });
    else missing.push({ field: 'date_text', question: 'Em que dia seria a compra?' });
  }

  const paying = paymentMethodOf(snapshot, e.payment_method_id);
  if (paying === null) missing.push({ field: 'payment_method_id', question: 'Em qual conta ou cartão? Use list_accounts para achar o id.' });

  if (missing.length > 0 || !amount.ok || paying === null) return resultOk({ summary: 'Faltam dados para simular.', missing });
  if (!snapshot.accounts.some((a) => a.id === paying.accountId && a.inCash)) {
    return resultOk({ summary: 'Esse pagamento sai de uma conta fora do saldo do dia a dia, como a reserva. Ele não muda a projeção, mas consome esse dinheiro.', missing: [] });
  }

  const outlook = getOutlook(snapshot, today);
  const comparison = comparePurchase(snapshot, today, paceEstimates(snapshot, today, OUTLOOK_MONTHS), {
    amount: amount.value, nInstallments: nInstallments !== null && nInstallments > 1 ? nInstallments : EXAMPLE_INSTALLMENTS, rate, paymentMethod: paying.method, laterDate,
  });
  if (outlook.type === 'incomplete' || comparison.type === 'incomplete') {
    const what = outlook.type === 'incomplete' ? [...outlook.missing.map((m) => MISSING_LABEL[m]), ...outlook.questions] : comparison.type === 'incomplete' ? comparison.pendingItems.map((p) => p.description) : [];
    return resultOk({ summary: `Falta informar no app para calcular: ${what.join('; ')}.`, missing: [] });
  }
  const said = nInstallments !== null && nInstallments > 1 ? { nInstallments } : null;
  const simulation = { comparison, amount: amount.value, paidWith: paying.paidWith, said, rate, estimate: outlook.estimate };
  return { ...resultOk({ summary: purchaseText(simulation), missing: [] }), simulation };
}
