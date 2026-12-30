import {
  referenceMonthOf, purchaseStatement, nationalBankHolidays, formatBrl, formatBrDate, formatRate, generateInstallments,
  parseDateText, parseInterestText, parseInstallmentsText, parseBrlAmount, monthInWords, addDays, addMonths, hasClosed, statementDepartures,
} from '@dape/core';
import type { Cents, ReferenceMonth, CivilDate, Ppm, Snapshot } from '@dape/core';
import type { Tx } from '../../ports/db-transaction-executor';
import type { NewProposal, ProposalPersistence } from '../../ports/proposals-repository';
import type { Clock } from '../../ports/clock';
import type { ReaderSnapshot } from '../../ports/snapshot-repository';
import { balanceNote } from './balance-note';
import { findSuspicions, pairSuspicion } from './find-suspicions';
import { currentStatementMonth, installmentsLeft } from './statement-plan';
import { proposalDataSchema } from '../../validation/transaction-input';
import type { ManualTransactionInput, ProposalData } from '../../validation/transaction-input';

export interface ProposalOutput {
  proposal_id: string;
  status: 'pending' | 'needs_data';
  missing: { field: string; question: string }[];
  summary: string;
  effects: string[];
  duplicate_suspicions: string[];
}

export interface ProposalDependencies {
  repo: ProposalPersistence;
  snapshot: ReaderSnapshot;
  clock: Clock;
  ids: () => string;
}

export type ProposalSource = 'manual' | 'chat' | 'photo' | 'pdf' | 'spreadsheet';
export interface BatchContext {
  batchId?: string | null;
  messageId?: string | null;
  documentInstallment?: { number: number; total: number } | null;
  statementMonth?: ReferenceMonth | null;
  /** What the earlier lines of the same document already took as their duplicate. */
  taken?: Set<string>;
}

type Missing = { field: string; question: string };

const QUESTIONS = {
  impreciseAmount: 'Preciso do valor exato. Qual é, certinho?',
  ambiguousAmount: 'Não deu para ter certeza do valor. Escreva com vírgula, como 84,90.',
  invalidAmount: 'Não entendi esse valor. Use algo como 84,90 ou 1.800.',
  date: 'Em que dia foi?',
  paymentMethod: 'Foi em qual conta ou cartão?',
  destination: 'Para qual conta foi?',
  installments: 'Em quantas parcelas? (de 1 a 120)',
  interest: 'Qual é a taxa de juros ao mês?',
  periodInterest: 'Por enquanto só entendo juros ao mês. Qual é a taxa mensal?',
  link: 'A qual cadastro isso se refere?',
  statementLink: 'Qual fatura você pagou?',
  debtLink: 'Qual dívida você pagou?',
  reversal: 'Qual compra você quer estornar?',
} as const;

function when(date: CivilDate, today: CivilDate): string {
  if (date === today) return 'hoje';
  if (date === addDays(today, -1)) return 'ontem';
  return formatBrDate(date);
}

function find<T extends { id: string }>(list: readonly T[], id: string | null): T | undefined {
  return id === null ? undefined : list.find((x) => x.id === id);
}

interface Resolved {
  data: ProposalData;
  missing: Missing[];
  effects: string[];
  summary: string;
}

function interpret(e: ManualTransactionInput, s: Snapshot, today: CivilDate, source: ProposalSource, ctx: BatchContext): Resolved {
  const missing: Missing[] = [];
  const effects: string[] = [];

  // Valor
  const readAmount = parseBrlAmount(e.amount_text);
  let amount: Cents | null = null;
  if (readAmount.ok) amount = readAmount.value;
  else missing.push({ field: 'amount', question: readAmount.error === 'imprecise' ? QUESTIONS.impreciseAmount : readAmount.error === 'ambiguous' ? QUESTIONS.ambiguousAmount : QUESTIONS.invalidAmount });

  // Data
  let date: CivilDate | null = today;
  if (e.date_text !== null && e.date_text.trim() !== '') {
    const d = parseDateText(e.date_text, today, 'past');
    if (d.ok) date = d.value;
    else {
      date = null;
      missing.push({ field: 'date', question: QUESTIONS.date });
    }
  }

  // Payment method (account or card), resolved only among the user's own records: nonexistent and foreign give the same answer
  const original = e.type === 'reversal' ? find(s.transactions, e.reversed_transaction_id) : undefined;
  if (e.type === 'reversal' && !original) missing.push({ field: 'reverses_transaction', question: QUESTIONS.reversal });

  let paymentMethodId: string | null = null;
  let paymentMethodType: 'account' | 'card' | null = null;
  let paymentMethodName = '';
  if (e.type === 'reversal') {
    if (original?.cardId) [paymentMethodId, paymentMethodType, paymentMethodName] = [original.cardId, 'card', find(s.cards, original.cardId)?.name ?? ''];
    else if (original?.accountId) [paymentMethodId, paymentMethodType, paymentMethodName] = [original.accountId, 'account', find(s.accounts, original.accountId)?.name ?? ''];
  } else {
    const account = find(s.accounts, e.payment_method_id);
    const card = e.type === 'expense' ? find(s.cards, e.payment_method_id) : undefined;
    if (account) [paymentMethodId, paymentMethodType, paymentMethodName] = [account.id, 'account', account.name];
    else if (card) [paymentMethodId, paymentMethodType, paymentMethodName] = [card.id, 'card', card.name];
    else missing.push({ field: 'paymentMethod', question: QUESTIONS.paymentMethod });
  }

  // Destination (transfer)
  let destinationId: string | null = null;
  let destinationName = '';
  if (e.type === 'transfer') {
    const destination = find(s.accounts, e.destination_id);
    if (!destination || destination.id === paymentMethodId) missing.push({ field: 'destination', question: QUESTIONS.destination });
    else [destinationId, destinationName] = [destination.id, destination.name];
  }

  // Parcelas e juros
  let installments = 1;
  if (e.installments_text !== null && e.installments_text.trim() !== '') {
    const p = parseInstallmentsText(e.installments_text);
    if (p.ok) installments = p.value;
    else missing.push({ field: 'installments', question: QUESTIONS.installments });
  }
  let rate: Ppm | null = null;
  if (installments > 1 && e.interest_text !== null && e.interest_text.trim() !== '') {
    const j = parseInterestText(e.interest_text);
    if (j.ok) rate = j.value;
    else missing.push({ field: 'interest', question: j.error === 'period_not_supported' ? QUESTIONS.periodInterest : QUESTIONS.interest });
  }

  // A card statement prints one installment: the purchase is the whole plan, so the next ones are not lost.
  const printed = ctx.documentInstallment ?? null;
  const isStatementPlan = e.type === 'expense' && paymentMethodType === 'card' && printed !== null && printed.total <= 120;
  if (isStatementPlan && amount !== null) {
    installments = printed.total;
    amount = (amount * installmentsLeft(printed)) as Cents;
  }
  // Kept even without a payment method: the card may be registered from the statement itself, after the reading.
  const statementMonth = paymentMethodType === 'account' ? null : (ctx.statementMonth ?? null);

  // Link (statement, debt, bill, income, receivable)
  let linkType: ProposalData['linkType'] = null;
  let linkId: string | null = null;
  const statement = e.type === 'statement_payment' ? find(s.statements, e.link_id) : undefined;
  const debt = e.type === 'debt_payment' ? find(s.debts, e.link_id) : undefined;
  if (e.type === 'statement_payment') {
    if (statement) [linkId, linkType] = [statement.id, 'statement'];
    else missing.push({ field: 'link', question: QUESTIONS.statementLink });
  } else if (e.type === 'debt_payment') {
    if (debt) [linkId, linkType] = [debt.id, 'debt'];
    else missing.push({ field: 'link', question: QUESTIONS.debtLink });
  } else if (e.link_id !== null) {
    const comp = find(s.bills, e.link_id);
    const income = find(s.incomes, e.link_id);
    const receivable = e.type === 'income' ? find(s.receivables, e.link_id) : undefined;
    if (comp) [linkId, linkType] = [comp.id, 'bill'];
    else if (income) [linkId, linkType] = [income.id, 'income'];
    else if (receivable) [linkId, linkType] = [receivable.id, 'receivables'];
    else missing.push({ field: 'link', question: QUESTIONS.link });
  }

  // Calculation (all through the core)
  let totalAmount: Cents | null = amount;
  let installmentsEffect = '';
  let installmentAmount = '';
  let interestText = '';
  if (amount !== null && date !== null && paymentMethodType !== null && installments > 1) {
    const card = paymentMethodType === 'card' ? find(s.cards, paymentMethodId) : undefined;
    const count = isStatementPlan ? installmentsLeft(printed) : installments;
    const first: ReferenceMonth = card
      ? currentStatementMonth({ date, card, statements: s.statements, statementMonth, documentInstallment: isStatementPlan ? printed : null })
      : referenceMonthOf(date);
    const g = generateInstallments({ total: amount, n: count, rate, firstReferenceMonth: first });
    totalAmount = g.totalAmount;
    const last = addMonths(first, count - 1);
    installmentAmount = formatBrl(g.installments[0]!.amount);
    interestText = rate === null || rate === 0 ? 'sem juros' : `com juros de ${formatRate(rate)} (total ${formatBrl(g.totalAmount)})`;
    installmentsEffect = `${count} parcelas de ${installmentAmount}, de ${monthInWords(first)} a ${monthInWords(last)}${isStatementPlan ? '' : `, ${interestText}`}.`;
  }

  // Readable effects
  if (amount !== null && date !== null && paymentMethodType !== null) {
    const note = balanceNote({ type: e.type, date, paymentMethodId, paymentMethodType, installments }, s, today);
    switch (e.type) {
      case 'expense':
        if (paymentMethodType === 'card') {
          const card = find(s.cards, paymentMethodId)!;
          if (statementMonth !== null) {
            const which = isStatementPlan ? `Parcela ${printed.number} de ${printed.total} na` : 'Entra na';
            effects.push(`${which} fatura de ${monthInWords(statementMonth)}.`);
            if (isSettled(s, card.id, statementMonth)) effects.push(SETTLED_STATEMENT);
          } else {
            const f = purchaseStatement(date, card, s.statements.filter((x) => x.cardId === card.id), nationalBankHolidays);
            effects.push(`Entra na fatura de ${monthInWords(f.referenceMonth)}, que vence em ${formatBrDate(f.dueAt)}.`);
            if (isSettled(s, card.id, f.referenceMonth)) effects.push(SETTLED_STATEMENT);
          }
          if (installmentsEffect) effects.push(installmentsEffect);
          effects.push('Não sai dinheiro da conta agora: o cartão só debita no vencimento da fatura.');
        } else if (installments > 1) {
          const withInterest = interestText.startsWith('com juros') ? `, ${interestText}` : '';
          effects.push(`Sai da conta ${paymentMethodName} em ${installments} parcelas de ${installmentAmount}, a primeira em ${formatBrDate(date)}${withInterest}.`);
        } else {
          effects.push(note ?? `Sai da conta ${paymentMethodName} em ${formatBrDate(date)}.`);
        }
        break;
      case 'income': effects.push(note ?? `Entra na conta ${paymentMethodName} em ${formatBrDate(date)}.`); break;
      case 'transfer': if (destinationId) effects.push(`Sai de ${paymentMethodName} e entra em ${destinationName} em ${formatBrDate(date)}.`); break;
      case 'statement_payment': {
        if (!statement) break;
        const owed = hasClosed(statement.closesAt, date) ? (statementDepartures(s, nationalBankHolidays)(statement.cardId, statement.referenceMonth)?.owed ?? 0) : 0;
        const month = monthInWords(statement.referenceMonth);
        effects.push(amount < owed
          ? `Paga parte da fatura de ${month}: ${formatBrl((owed - amount) as Cents)} continuam em aberto. Não é uma despesa nova.`
          : `Paga a fatura de ${month}: não é uma despesa nova.`);
        break;
      }
      case 'debt_payment': if (debt) effects.push(`Reduz a dívida ${debt.description} em ${formatBrDate(date)}.`); break;
      case 'reversal': effects.push('Devolve o valor ao mesmo meio da compra original.'); break;
    }
  }
  if (e.nickname_counterpart !== null && e.nickname_counterpart.trim() !== '' && amount !== null) {
    effects.push(`Vou anotar que ${e.nickname_counterpart.trim()} te deve ${formatBrl(amount)}, sem data combinada: não entra na projeção até você combinar data e valor.`);
  }

  // Summary: "R$ 84,90 · Mercado · hoje · Conta Itaú"
  const parts = [
    amount === null ? null : isStatementPlan
      ? `${formatBrl((amount / installmentsLeft(printed)) as Cents)} · parcela ${printed.number} de ${printed.total}`
      : installments > 1 ? `${formatBrl(amount)} em ${installments}x` : formatBrl(amount),
    e.description.trim() || null,
    date === null ? null : when(date, today),
    paymentMethodName || null,
  ].filter((p): p is string => p !== null);

  const data: ProposalData = {
    type: e.type, amount, totalAmount, description: e.description.trim(), date, paymentMethodId, paymentMethodType, destinationId, installments, interestPpm: rate,
    category: e.category, reversedId: original?.id ?? null, linkId, linkType,
    nicknameCounterpart: e.nickname_counterpart === null || e.nickname_counterpart.trim() === '' ? null : e.nickname_counterpart.trim(),
    source, kind: 'transaction', transactionProposalId: null, documentInstallment: printed, statementMonth,
  };
  return { data, missing, effects, summary: parts.join(' · ') };
}

function describeSuspicion(type: string, l: Snapshot['transactions'][number]): string {
  const base = `"${l.description}" de ${formatBrl(l.totalAmount)} em ${formatBrDate(l.date)}`;
  if (type === 'same_external_id') return `Já existe um lançamento com o mesmo código do banco: ${base}.`;
  if (type === 'known_installment') return `Essa parcela já está lançada em ${base}.`;
  return `Parece com ${base}.`;
}

/** Never silent: the purchase counts as spending, but no money leaves for it. */
const SETTLED_STATEMENT = 'Essa fatura já está paga no app: esse valor não sai do saldo de novo. Se o banco ainda vai cobrar, desfaça o pagamento e anote o valor certo.';

function isSettled(s: Snapshot, cardId: string, month: ReferenceMonth): boolean {
  const leaves = statementDepartures(s, nationalBankHolidays)(cardId, month);
  const statement = s.statements.find((f) => f.cardId === cardId && f.referenceMonth === month);
  return leaves !== null && leaves.paid !== null && statement !== undefined && statement.reportedTotal !== null;
}

/**
 * Shared by the manual form and the AI. Interprets everything with the core, computes the effects, detects duplicates
 * and stores the proposal as `pending` (does not affect the projection). If data is missing, returns `needs_data` with questions.
 */
export async function createProposal(
  dep: ProposalDependencies,
  tx: Tx,
  input: ManualTransactionInput,
  source: ProposalSource,
  context: BatchContext = {},
): Promise<ProposalOutput> {
  const { snapshot } = await dep.snapshot.load(tx);
  const today = dep.clock.today();
  const r = interpret(input, snapshot, today, source, context);

  const d = r.data;
  const found = findSuspicions(proposalDataSchema.parse(d), snapshot);
  const suspicions = found.flatMap((x) => {
    const l = snapshot.transactions.find((t) => t.id === x.transactionId);
    return l ? [describeSuspicion(x.type, l)] : [];
  });
  const suspicionId = pairSuspicion(proposalDataSchema.parse(d), snapshot, context.taken ?? new Set());

  const id = dep.ids();
  const line: NewProposal = {
    id, data: proposalDataSchema.parse(d), missingFields: r.missing.map((f) => f.field), suspectedDuplicateOf: suspicionId,
    batchId: context.batchId ?? null, messageId: context.messageId ?? null,
  };
  await dep.repo.insert(tx, line);

  if (d.nicknameCounterpart !== null && d.amount !== null) {
    await dep.repo.insert(tx, {
      id: dep.ids(),
      data: proposalDataSchema.parse({ ...d, kind: 'receivables', transactionProposalId: id }),
      missingFields: [], suspectedDuplicateOf: null, batchId: context.batchId ?? null, messageId: context.messageId ?? null,
    });
  }

  return {
    proposal_id: id,
    status: r.missing.length > 0 ? 'needs_data' : 'pending',
    missing: r.missing, summary: r.summary, effects: r.effects, duplicate_suspicions: suspicions,
  };
}
