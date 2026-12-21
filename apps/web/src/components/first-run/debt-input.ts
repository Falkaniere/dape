import { cents, formatBrl, parseBrlAmount, parseInstallmentsText } from '@dape/core';

export type DebtInput = { ok: true; url: string; body: Record<string, unknown> } | { ok: false; message: string };
export type GrowingDebtType = 'revolving' | 'overdraft' | 'other';

const AMOUNT_MESSAGES = {
  imprecise: 'Preciso do valor exato. Qual é, certinho?',
  ambiguous: 'Não deu para ter certeza do valor. Escreva com vírgula, como 84,90.',
  invalid: 'Não entendi esse valor. Use algo como 84,90 ou 1.800.',
} as const;

/** What is left of a loan or booklet: an installment expense that starts at the next due date. */
export function installmentPlanInput(p: { description: string; amount: string; remaining: string; nextDue: string; accountId: string; today: string }): DebtInput {
  const amount = parseBrlAmount(p.amount);
  if (!amount.ok) return { ok: false, message: AMOUNT_MESSAGES[amount.error] };
  const remaining = parseInstallmentsText(p.remaining);
  if (!remaining.ok) return { ok: false, message: 'Quantas parcelas faltam? Use um número de 1 a 120.' };
  const total = amount.value * remaining.value;
  if (!Number.isSafeInteger(total)) return { ok: false, message: AMOUNT_MESSAGES.invalid };
  const due = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p.nextDue);
  if (!due) return { ok: false, message: 'Em que dia vence a próxima parcela?' };
  if (p.nextDue <= p.today) return { ok: false, message: 'A próxima parcela precisa vencer depois de hoje. Se vence hoje, pague e conte só as que sobram.' };
  return {
    ok: true,
    url: '/api/transactions',
    body: {
      type: 'expense', amount_text: formatBrl(cents(total)), description: p.description, date_text: `${due[3]}/${due[2]}/${due[1]}`,
      payment_method_id: p.accountId, destination_id: null, installments_text: String(remaining.value), interest_text: null,
      category: 'debts', reversed_transaction_id: null, link_id: null, nickname_counterpart: null,
    },
  };
}

/** A debt that grows with interest. "14,5" is read as a monthly rate, which is what the label asks for. */
export function growingDebtInput(p: { type: GrowingDebtType; creditor: string; balance: string; rate: string; payment: string }): DebtInput {
  if (p.balance.trim() === '') return { ok: false, message: 'Quanto você deve hoje?' };
  if (p.payment.trim() === '') return { ok: false, message: 'Quanto você consegue pagar por mês?' };
  const rate = p.rate.trim().replace(/\s*%$/, '');
  if (/^0+([.,]0+)?$/.test(rate)) return { ok: false, message: 'Se a dívida não tem juros, escolha "Parcelas fixas".' };
  return {
    ok: true,
    url: '/api/registry/debts',
    body: {
      type: p.type, creditor: p.creditor, balance_text: p.balance, planned_payment_text: p.payment,
      rate_text: /^\d+([.,]\d+)?$/.test(rate) ? `${rate}% ao mês` : p.rate.trim(),
    },
  };
}
