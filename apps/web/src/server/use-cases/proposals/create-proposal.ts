import {
  periodOf, detectDuplicates, purchaseInvoice, holidaysBankingNational, formatBR, formatDateBR, generateInstallments,
  parseDateText, parseInterestText, parseInstallmentsText, parseValueBR, monthBySpelledOut, addDays, addMonths,
} from '@dape/core';
import type { Cents, Period, DateCivil, Ppm, Snapshot } from '@dape/core';
import type { Tx } from '../../ports/executor-transactional';
import type { NewProposal, ProposalPersistence } from '../../ports/repository-proposals';
import type { Clock } from '../../ports/clock';
import type { SnapshotReader } from '../../ports/repository-snapshot';
import { schemaDataProposal } from '../../validation/input-entry';
import type { DataProposal, InputEntry } from '../../validation/input-entry';

export interface OutputProposal {
  proposal_id: string;
  status: 'pending' | 'data_needs';
  missing: { field: string; question: string }[];
  summary: string;
  effects: string[];
  suspicious_duplicate: string[];
}

export interface ProposalDependencies {
  repo: ProposalPersistence;
  snapshot: SnapshotReader;
  clock: Clock;
  ids: () => string;
}

export type ProposalSource = 'manual' | 'chat' | 'photo' | 'pdf';
export interface BatchContext {
  batchId?: string | null;
  messageId?: string | null;
  documentInstallment?: { number: number; total: number } | null;
}

type Missing = { field: string; question: string };

const Questions = {
  valueImprecise: 'Preciso do valor exato. Qual é, certinho?',
  valueAmbiguous: 'Não deu para ter certeza do valor. Escreva com vírgula, como 84,90.',
  valueInvalid: 'Não entendi esse valor. Use algo como 84,90 ou 1.800.',
  date: 'Em que dia foi?',
  method: 'Foi em qual conta ou cartão?',
  destination: 'Para qual conta foi?',
  installments: 'Em quantas parcelas? (de 1 a 120)',
  interest: 'Qual é a taxa de juros ao mês?',
  interestPeriod: 'Por enquanto só entendo juros ao mês. Qual é a taxa mensal?',
  link: 'A qual cadastro isso se refere?',
  linkInvoice: 'Qual fatura você pagou?',
  linkDebt: 'Qual dívida você pagou?',
  reversal: 'Qual compra você quer estornar?',
} as const;

function formatRate(rate: Ppm): string {
  const integer = Math.floor(rate / 10_000);
  const fraction = String(rate % 10_000).padStart(4, '0').replace(/0+$/, '');
  return `${fraction === '' ? integer : `${integer},${fraction}`}% ao mês`;
}

function when(date: DateCivil, today: DateCivil): string {
  if (date === today) return 'hoje';
  if (date === addDays(today, -1)) return 'ontem';
  return formatDateBR(date);
}

function find<T extends { id: string }>(list: readonly T[], id: string | null): T | undefined {
  return id === null ? undefined : list.find((x) => x.id === id);
}

interface Resolved {
  data: DataProposal;
  missing: Missing[];
  effects: string[];
  summary: string;
}

function interpret(e: InputEntry, s: Snapshot, today: DateCivil, source: ProposalSource, ctx: BatchContext): Resolved {
  const missing: Missing[] = [];
  const effects: string[] = [];

  // Valor
  const valueRead = parseValueBR(e.value_text);
  let value: Cents | null = null;
  if (valueRead.ok) value = valueRead.value;
  else missing.push({ field: 'value', question: valueRead.error === 'imprecise' ? Questions.valueImprecise : valueRead.error === 'ambiguous' ? Questions.valueAmbiguous : Questions.valueInvalid });

  // Data
  let date: DateCivil | null = today;
  if (e.date_text !== null && e.date_text.trim() !== '') {
    const d = parseDateText(e.date_text, today, 'past');
    if (d.ok) date = d.value;
    else {
      date = null;
      missing.push({ field: 'date', question: Questions.date });
    }
  }

  // Method (account or card), resolved only among the user's own records: nonexistent and foreign give the same answer
  const original = e.type === 'reversal' ? find(s.entries, e.reverses_entry_id) : undefined;
  if (e.type === 'reversal' && !original) missing.push({ field: 'reverses_entry', question: Questions.reversal });

  let methodId: string | null = null;
  let methodType: 'account' | 'card' | null = null;
  let methodName = '';
  if (e.type === 'reversal') {
    if (original?.cardId) [methodId, methodType, methodName] = [original.cardId, 'card', find(s.cards, original.cardId)?.name ?? ''];
    else if (original?.accountId) [methodId, methodType, methodName] = [original.accountId, 'account', find(s.accounts, original.accountId)?.name ?? ''];
  } else {
    const account = find(s.accounts, e.method_id);
    const card = e.type === 'expense' ? find(s.cards, e.method_id) : undefined;
    if (account) [methodId, methodType, methodName] = [account.id, 'account', account.name];
    else if (card) [methodId, methodType, methodName] = [card.id, 'card', card.name];
    else missing.push({ field: 'method', question: Questions.method });
  }

  // Destination (transfer)
  let destinationId: string | null = null;
  let destinationName = '';
  if (e.type === 'transfer') {
    const destination = find(s.accounts, e.destination_id);
    if (!destination || destination.id === methodId) missing.push({ field: 'destination', question: Questions.destination });
    else [destinationId, destinationName] = [destination.id, destination.name];
  }

  // Parcelas e juros
  let installments = 1;
  if (e.installments_text !== null && e.installments_text.trim() !== '') {
    const p = parseInstallmentsText(e.installments_text);
    if (p.ok) installments = p.value;
    else missing.push({ field: 'installments', question: Questions.installments });
  }
  let rate: Ppm | null = null;
  if (installments > 1 && e.interest_text !== null && e.interest_text.trim() !== '') {
    const j = parseInterestText(e.interest_text);
    if (j.ok) rate = j.value;
    else missing.push({ field: 'interest', question: j.error === 'period_not_supported' ? Questions.interestPeriod : Questions.interest });
  }

  // Link (invoice, debt, commitment, income, receivable)
  let linkType: DataProposal['linkType'] = null;
  let linkId: string | null = null;
  const invoice = e.type === 'payment_invoice' ? find(s.invoices, e.link_id) : undefined;
  const debt = e.type === 'payment_debt' ? find(s.debts, e.link_id) : undefined;
  if (e.type === 'payment_invoice') {
    if (invoice) [linkId, linkType] = [invoice.id, 'invoice'];
    else missing.push({ field: 'link', question: Questions.linkInvoice });
  } else if (e.type === 'payment_debt') {
    if (debt) [linkId, linkType] = [debt.id, 'debt'];
    else missing.push({ field: 'link', question: Questions.linkDebt });
  } else if (e.link_id !== null) {
    const comp = find(s.commitments, e.link_id);
    const income = find(s.incomes, e.link_id);
    if (comp) [linkId, linkType] = [comp.id, 'commitment'];
    else if (income) [linkId, linkType] = [income.id, 'income'];
    else missing.push({ field: 'link', question: Questions.link });
  }

  // Calculation (everything through the core)
  let valueTotal: Cents | null = value;
  let effectInstallments = '';
  let installmentValue = '';
  let interestText = '';
  if (value !== null && date !== null && methodType !== null && installments > 1) {
    const card = methodType === 'card' ? find(s.cards, methodId) : undefined;
    const first: Period = card
      ? purchaseInvoice(date, card, s.invoices.filter((f) => f.cardId === card.id), holidaysBankingNational).period
      : periodOf(date);
    const g = generateInstallments({ total: value, n: installments, rate, firstPeriod: first });
    valueTotal = g.valueTotal;
    const last = addMonths(first, installments - 1);
    installmentValue = formatBR(g.installments[0]!.value);
    interestText = rate === null || rate === 0 ? 'sem juros' : `com juros de ${formatRate(rate)} (total ${formatBR(g.valueTotal)})`;
    effectInstallments = `${installments} parcelas de ${installmentValue}, de ${monthBySpelledOut(first)} a ${monthBySpelledOut(last)}, ${interestText}.`;
  }

  // Readable effects
  if (value !== null && date !== null && methodType !== null) {
    switch (e.type) {
      case 'expense':
        if (methodType === 'card') {
          const card = find(s.cards, methodId)!;
          const f = purchaseInvoice(date, card, s.invoices.filter((x) => x.cardId === card.id), holidaysBankingNational);
          effects.push(`Entra na fatura de ${monthBySpelledOut(f.period)}, que vence em ${formatDateBR(f.dueAt)}.`);
          if (effectInstallments) effects.push(effectInstallments);
          effects.push('Não sai dinheiro da conta agora: o cartão só debita no vencimento da fatura.');
        } else if (installments > 1) {
          const withInterest = interestText.startsWith('com juros') ? `, ${interestText}` : '';
          effects.push(`Sai da conta ${methodName} em ${installments} parcelas de ${installmentValue}, a primeira em ${formatDateBR(date)}${withInterest}.`);
        } else {
          effects.push(`Sai da conta ${methodName} em ${formatDateBR(date)}.`);
        }
        break;
      case 'revenue': effects.push(`Entra na conta ${methodName} em ${formatDateBR(date)}.`); break;
      case 'transfer': if (destinationId) effects.push(`Sai de ${methodName} e entra em ${destinationName} em ${formatDateBR(date)}.`); break;
      case 'payment_invoice': if (invoice) effects.push(`Paga a fatura de ${monthBySpelledOut(invoice.period)}: não é uma despesa nova.`); break;
      case 'payment_debt': if (debt) effects.push(`Reduz a dívida ${debt.description} em ${formatDateBR(date)}.`); break;
      case 'reversal': effects.push('Devolve o valor ao mesmo meio da compra original.'); break;
    }
  }
  if (e.counterparty_nickname !== null && e.counterparty_nickname.trim() !== '' && value !== null) {
    effects.push(`Vou anotar que ${e.counterparty_nickname.trim()} te deve ${formatBR(value)}, sem data combinada: não entra no Mapa até você combinar data e valor.`);
  }

  // Summary: "R$ 84,90 · Mercado · hoje · Conta Itaú"
  const parts = [
    value === null ? null : installments > 1 ? `${formatBR(value)} em ${installments}x` : formatBR(value),
    e.description.trim() || null,
    date === null ? null : when(date, today),
    methodName || null,
  ].filter((p): p is string => p !== null);

  const data: DataProposal = {
    type: e.type, value, valueTotal, description: e.description.trim(), date, methodId, methodType, destinationId, installments, interestPpm: rate,
    category: e.category, reversesId: original?.id ?? null, linkId, linkType,
    counterpartyNickname: e.counterparty_nickname === null || e.counterparty_nickname.trim() === '' ? null : e.counterparty_nickname.trim(),
    source, kind: 'entry', entryIdProposal: null, documentInstallment: ctx.documentInstallment ?? null,
  };
  return { data, missing, effects, summary: parts.join(' · ') };
}

function describeSuspicious(type: string, l: Snapshot['entries'][number]): string {
  const base = `"${l.description}" de ${formatBR(l.valueTotal)} em ${formatDateBR(l.date)}`;
  if (type === 'same_id_external') return `Já existe um lançamento com o mesmo código do banco: ${base}.`;
  if (type === 'installment_known') return `Essa parcela já está lançada em ${base}.`;
  return `Parece com ${base}.`;
}

/**
 * Shared by the manual form and the AI. Interprets everything with the core, computes the effects, detects duplicates
 * and saves the proposal as `pending` (does not affect the Map). If data is missing, returns `needs_data` with questions.
 */
export async function createProposal(
  dep: ProposalDependencies,
  tx: Tx,
  input: InputEntry,
  source: ProposalSource,
  context: BatchContext = {},
): Promise<OutputProposal> {
  const { snapshot } = await dep.snapshot.load(tx);
  const today = dep.clock.today();
  const r = interpret(input, snapshot, today, source, context);

  let idSuspicious: string | null = null;
  const suspicious: string[] = [];
  const d = r.data;
  if ((d.type === 'expense' || d.type === 'revenue') && d.valueTotal !== null && d.date !== null && d.methodId !== null && (d.installments === 1 || d.documentInstallment !== null)) {
    const found = detectDuplicates(
      {
        value: (d.valueTotal) as Cents, date: d.date as DateCivil, accountId: d.methodType === 'account' ? d.methodId : null,
        cardId: d.methodType === 'card' ? d.methodId : null, source, idExternal: null, installment: d.documentInstallment,
      },
      snapshot.entries,
      snapshot.installments,
    );
    for (const s of found) {
      const l = snapshot.entries.find((x) => x.id === s.entryId);
      if (l) suspicious.push(describeSuspicious(s.type, l));
    }
    idSuspicious = found[0]?.entryId ?? null;
  }

  const id = dep.ids();
  const line: NewProposal = {
    id, data: schemaDataProposal.parse(d), fieldsMissing: r.missing.map((f) => f.field), suspiciousDuplicateOf: idSuspicious,
    batchId: context.batchId ?? null, messageId: context.messageId ?? null,
  };
  await dep.repo.insert(tx, line);

  if (d.counterpartyNickname !== null && d.value !== null) {
    await dep.repo.insert(tx, {
      id: dep.ids(),
      data: schemaDataProposal.parse({ ...d, kind: 'receivable', entryIdProposal: id }),
      fieldsMissing: [], suspiciousDuplicateOf: null, batchId: context.batchId ?? null, messageId: context.messageId ?? null,
    });
  }

  return {
    proposal_id: id,
    status: r.missing.length > 0 ? 'data_needs' : 'pending',
    missing: r.missing, summary: r.summary, effects: r.effects, suspicious_duplicate: suspicious,
  };
}
