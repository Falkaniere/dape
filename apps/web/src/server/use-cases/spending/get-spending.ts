import {
  OUTLOOK_MONTHS, accountSpendingLines, add, categoryTotals, cents, formatBrDate, formatBrl, nationalBankHolidays, openSpending, paceEstimates, referenceMonthOf,
  statementBreakdown, statementOutlook,
} from '@dape/core';
import type { AccountSpendingLine, CategoryTotal, Cents, CivilDate, ReferenceMonth, Snapshot, StatementLine } from '@dape/core';
import { NO_CATEGORY, categoryLabel, categoryOptions } from '@/categories';
import type { CategoryOption } from '@/categories';
import type { CategoryCeiling } from '../../ports/category-ceilings-repository';
import { tiedTo } from '../proposals/tied-transactions';
import type { TransactionDraft } from '../../validation/transaction-input';

export interface SpendingCategory extends Omit<CategoryTotal, 'category'> {
  /** null: not classified yet. */
  id: string | null;
  label: string;
}

export interface SpendingItem {
  /** Transaction to undo: of a refund, the refund itself. */
  id: string;
  date: CivilDate;
  description: string;
  /** Negative when it came back. */
  amount: Cents;
  isRefund: boolean;
  categoryLabel: string;
  counterpart: string | null;
  installment: { number: number; total: number } | null;
  paymentMethodName: string;
  canClassify: boolean;
  category: string | null;
  /** Starting values to correct it; null when correcting would lose something, and it can only be undone. */
  correction: TransactionDraft | null;
  /** What has to be undone before this purchase can leave. */
  tied: ReturnType<typeof tiedTo>;
}

export interface SpendingPerson {
  nickname: string;
  /** In what the screen shows (the open statement or the month); null when they only owe for something else. */
  amount: Cents | null;
  /** Sum of `debts`. */
  left: Cents;
  /** What they still have to pay back, whenever it was bought. */
  debts: { receivableId: string; description: string; date: CivilDate; left: Cents }[];
  payments: { id: string; date: CivilDate; amount: Cents }[];
}

export interface Spending {
  /** `statement`: the open statement of each card. `month`: without a card, what left the accounts in the calendar month. */
  basis: 'statement' | 'month';
  month: ReferenceMonth;
  statements: { cardName: string; closesAt: CivilDate }[];
  categories: SpendingCategory[];
  /** What still fits under the ceiling of the statements, as in Agora; null without a card or while it cannot be calculated. */
  left: Cents | null;
  people: SpendingPerson[];
  /** owed = spending + installments + third parties − advance */
  totals: { spending: Cents; installments: Cents; thirdParties: Cents; advance: Cents; owed: Cents };
  transactions: SpendingItem[];
  /** Purchases without a category, including one whose refund is what shows here. */
  toClassify: Pick<SpendingItem, 'id' | 'date' | 'description' | 'amount' | 'category'>[];
  /** With a card: Pix, debit and cash of the month. They do not enter the statement. `spending` is only the user's own. */
  outsideCard: { spending: Cents; thirdParties: { counterpart: string; amount: Cents }[]; transactions: SpendingItem[] } | null;
  categoryOptions: CategoryOption[];
}

type Line = AccountSpendingLine & Partial<Pick<StatementLine, 'referenceMonth'>>;

function itemsOf(s: Snapshot, lines: readonly Line[]): SpendingItem[] {
  const byId = new Map(s.transactions.map((t) => [t.id, t]));
  const names = new Map([...s.cards, ...s.accounts].map((m) => [m.id, m.name]));

  return lines.flatMap((l): SpendingItem[] => {
    const t = byId.get(l.transactionId);
    if (!t) return [];
    const isRefund = t.type === 'reversal';
    const purchase = isRefund ? (byId.get(t.reversedId ?? '') ?? t) : t;
    const stored = s.installments.find((i) => i.transactionId === t.id && i.referenceMonth === l.referenceMonth);
    const paymentMethodId = purchase.cardId ?? purchase.accountId ?? '';
    const tied = tiedTo(s, t.id);
    const correctable = !isRefund && t.nInstallments === 1 && tied === null;
    return [{
      id: t.id, date: t.date, description: t.description === '' ? purchase.description : t.description, amount: l.amount, isRefund,
      categoryLabel: l.category === null ? NO_CATEGORY : categoryLabel(l.category), counterpart: l.counterpart,
      installment: stored !== undefined && stored.total > 1 ? { number: stored.number, total: stored.total } : null,
      paymentMethodName: names.get(paymentMethodId) ?? '', canClassify: l.kind === 'spending' && !isRefund, category: l.category, tied,
      correction: !correctable ? null : {
        type: 'expense', amountText: formatBrl(t.totalAmount).replace(/^R\$\s*/, ''), description: t.description, dateText: formatBrDate(t.date), paymentMethodId,
        installmentsText: '', interestText: '', category: l.category, linkId: s.bills.some((b) => b.id === t.billId) ? t.billId : null,
        nicknameCounterpart: l.counterpart, unread: [],
      },
    }];
  }).sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
}

/** Everyone with a purchase on the screen, and whoever still owes something: they usually pay after the statement closed. */
function peopleOf(s: Snapshot, shownIds: ReadonlySet<string>, thirdParties: readonly { counterpart: string; amount: Cents }[], month: ReferenceMonth): SpendingPerson[] {
  const owed = s.receivables.flatMap((r) => {
    const purchase = s.transactions.find((t) => t.id === r.transactionId);
    if (!purchase || purchase.counterpart === null) return [];
    const payments = s.transactions.filter((t) => t.type === 'income' && t.receivableId === r.id);
    const refunds = s.transactions.filter((t) => t.type === 'reversal' && t.reversedId === purchase.id);
    const back = add(...[...payments, ...refunds].map((t) => t.totalAmount));
    const left = cents(r.paidOffAt === null ? Math.max(0, (r.amount ?? purchase.totalAmount) - back) : 0);
    const recent = left > 0 || shownIds.has(purchase.id);
    return [{ purchase, left, receivableId: r.id, payments: payments.filter((p) => recent || referenceMonthOf(p.date) === month) }];
  });
  const shown = new Map(thirdParties.map((p) => [p.counterpart, p.amount]));
  const others = owed.filter((o) => o.left > 0 || o.payments.length > 0).flatMap((o) => (o.purchase.counterpart === null ? [] : [o.purchase.counterpart]));
  return [...new Set([...shown.keys(), ...others])].map((nickname) => {
    const theirs = owed.filter((o) => o.purchase.counterpart === nickname);
    return {
      nickname, amount: shown.get(nickname) ?? null, left: add(...theirs.map((o) => o.left)),
      debts: theirs.filter((o) => o.left > 0).map(({ receivableId, purchase, left }) => ({ receivableId, description: purchase.description, date: purchase.date, left })),
      payments: theirs.flatMap((o) => o.payments.map((p) => ({ id: p.id, date: p.date, amount: p.totalAmount }))),
    };
  });
}

function toClassify(s: Snapshot, lines: readonly Line[]): Spending['toClassify'] {
  const byId = new Map(s.transactions.map((t) => [t.id, t]));
  const purchases = lines.filter((l) => l.kind === 'spending' && l.category === null).flatMap((l) => {
    const t = byId.get(l.transactionId);
    const purchase = t?.type === 'reversal' ? byId.get(t.reversedId ?? '') : t;
    return purchase ? [purchase] : [];
  });
  return [...new Set(purchases)].map((t) => ({ id: t.id, date: t.date, description: t.description, amount: t.totalAmount, category: null }));
}

/** Gastos screen: what weighs in the open statement. Every sum comes from the core. */
export function getSpending(s: Snapshot, ceilings: readonly CategoryCeiling[], today: CivilDate): Spending {
  const month = referenceMonthOf(today);
  const open = openSpending(s, today, nationalBankHolidays);
  const fromAccounts = accountSpendingLines(s, month);
  const outlook = open.statements.length > 0 ? statementOutlook(s, today, paceEstimates(s, today, OUTLOOK_MONTHS)) : null;
  const basis = open.statements.length > 0 ? 'statement' : 'month';
  const lines: readonly Line[] = basis === 'statement' ? open.lines : fromAccounts;
  const breakdown = statementBreakdown(lines);
  const chosen = new Map(ceilings.flatMap((x): [string, Cents][] => (x.amount === null ? [] : [[x.category, x.amount]])));
  const outside = statementBreakdown(fromAccounts);
  const shownIds = new Set([...lines, ...fromAccounts].map((l) => l.transactionId));
  return {
    basis,
    month,
    statements: open.statements
      .map((o) => ({ cardName: s.cards.find((card) => card.id === o.cardId)?.name ?? '', closesAt: o.closesAt }))
      .sort((a, b) => (a.closesAt < b.closesAt ? -1 : 1)),
    left: outlook?.type === 'complete' ? outlook.left : null,
    categories: categoryTotals(lines, chosen).map(({ category, ...total }) => ({ id: category, label: category === null ? NO_CATEGORY : categoryLabel(category), ...total })),
    people: peopleOf(s, shownIds, breakdown.thirdParties, month),
    totals: {
      spending: breakdown.spending, installments: breakdown.installments, thirdParties: breakdown.thirdPartyTotal, advance: open.advance,
      owed: cents(breakdown.total - open.advance),
    },
    transactions: itemsOf(s, lines),
    toClassify: toClassify(s, lines),
    outsideCard: basis === 'month' || fromAccounts.length === 0 ? null : { spending: outside.spending, thirdParties: outside.thirdParties, transactions: itemsOf(s, fromAccounts) },
    categoryOptions: categoryOptions([...ceilings.map((x) => x.category), ...s.transactions.flatMap((t) => (t.category === null ? [] : [t.category]))]),
  };
}
