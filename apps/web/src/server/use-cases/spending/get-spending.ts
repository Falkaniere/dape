import {
  accountSpendingLines, add, categoryTotals, cents, formatBrDate, formatBrl, nationalBankHolidays, openSpending, referenceMonthOf, statementBreakdown,
} from '@dape/core';
import type { AccountSpendingLine, CategoryTotal, Cents, CivilDate, ReferenceMonth, Snapshot, StatementLine } from '@dape/core';
import { NO_CATEGORY, categoryLabel, categoryOptions } from '@/categories';
import type { CategoryOption } from '@/categories';
import type { CategoryCeiling } from '../../ports/category-ceilings-repository';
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
}

export interface SpendingPerson {
  nickname: string;
  /** In this statement. */
  amount: Cents;
  /** What they still have to pay back of the purchases in this statement. */
  debts: { receivableId: string; description: string; date: CivilDate; left: Cents }[];
  payments: { id: string; date: CivilDate; amount: Cents }[];
}

export interface Spending {
  /** `statement`: the open statement of each card. `month`: without a card, what left the accounts in the calendar month. */
  basis: 'statement' | 'month';
  month: ReferenceMonth;
  statements: { cardName: string; closesAt: CivilDate }[];
  categories: SpendingCategory[];
  people: SpendingPerson[];
  /** owed = spending + installments + third parties − advance */
  totals: { spending: Cents; installments: Cents; thirdParties: Cents; advance: Cents; owed: Cents };
  transactions: SpendingItem[];
  /** With a card: Pix, debit and cash of the month. They do not enter the statement. */
  outsideCard: { total: Cents; transactions: SpendingItem[] } | null;
  categoryOptions: CategoryOption[];
}

type Line = AccountSpendingLine & Partial<Pick<StatementLine, 'referenceMonth'>>;

function itemsOf(s: Snapshot, lines: readonly Line[]): SpendingItem[] {
  const byId = new Map(s.transactions.map((t) => [t.id, t]));
  const names = new Map([...s.cards, ...s.accounts].map((m) => [m.id, m.name]));
  const refunded = new Set(s.transactions.flatMap((t) => (t.type === 'reversal' && t.reversedId !== null ? [t.reversedId] : [])));
  const settled = new Set(s.transactions.flatMap((t) => (t.receivableId === null ? [] : [t.receivableId])));
  const paidBack = new Set(s.receivables.filter((r) => settled.has(r.id)).map((r) => r.transactionId));

  return lines.flatMap((l): SpendingItem[] => {
    const t = byId.get(l.transactionId);
    if (!t) return [];
    const isRefund = t.type === 'reversal';
    const purchase = isRefund ? (byId.get(t.reversedId ?? '') ?? t) : t;
    const stored = s.installments.find((i) => i.transactionId === t.id && i.referenceMonth === l.referenceMonth);
    const paymentMethodId = purchase.cardId ?? purchase.accountId ?? '';
    const correctable = !isRefund && t.nInstallments === 1 && !refunded.has(t.id) && !paidBack.has(t.id);
    return [{
      id: t.id, date: t.date, description: t.description === '' ? purchase.description : t.description, amount: l.amount, isRefund,
      categoryLabel: l.category === null ? NO_CATEGORY : categoryLabel(l.category), counterpart: l.counterpart,
      installment: stored !== undefined && stored.total > 1 ? { number: stored.number, total: stored.total } : null,
      paymentMethodName: names.get(paymentMethodId) ?? '', canClassify: l.kind === 'spending' && !isRefund, category: l.category,
      correction: !correctable ? null : {
        type: 'expense', amountText: formatBrl(t.totalAmount).replace(/^R\$\s*/, ''), description: t.description, dateText: formatBrDate(t.date), paymentMethodId,
        installmentsText: '', interestText: '', category: l.category, linkId: s.bills.some((b) => b.id === t.billId) ? t.billId : null,
        nicknameCounterpart: l.counterpart, unread: [],
      },
    }];
  }).sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
}

function peopleOf(s: Snapshot, lines: readonly Line[], thirdParties: readonly { counterpart: string; amount: Cents }[]): SpendingPerson[] {
  return thirdParties.map(({ counterpart, amount }) => {
    const purchaseIds = new Set(lines.filter((l) => l.counterpart === counterpart).map((l) => l.transactionId));
    const purchases = s.transactions.filter((t) => purchaseIds.has(t.id));
    const receivables = s.receivables.filter((r) => purchaseIds.has(r.transactionId));
    const payments = s.transactions.filter((t) => t.type === 'income' && receivables.some((r) => r.id === t.receivableId));
    return {
      nickname: counterpart, amount,
      debts: receivables.flatMap((r) => {
        const purchase = purchases.find((t) => t.id === r.transactionId);
        if (!purchase) return [];
        const left = cents((r.amount ?? purchase.totalAmount) - add(...payments.filter((p) => p.receivableId === r.id).map((p) => p.totalAmount)));
        return left > 0 ? [{ receivableId: r.id, description: purchase.description, date: purchase.date, left }] : [];
      }),
      payments: payments.map((p) => ({ id: p.id, date: p.date, amount: p.totalAmount })),
    };
  });
}

/** Gastos screen: what weighs in the open statement. Every sum comes from the core. */
export function getSpending(s: Snapshot, ceilings: readonly CategoryCeiling[], today: CivilDate): Spending {
  const month = referenceMonthOf(today);
  const open = openSpending(s, today, nationalBankHolidays);
  const fromAccounts = accountSpendingLines(s, month);
  const basis = open.statements.length > 0 ? 'statement' : 'month';
  const lines: readonly Line[] = basis === 'statement' ? open.lines : fromAccounts;
  const breakdown = statementBreakdown(lines);
  const chosen = new Map(ceilings.flatMap((x): [string, Cents][] => (x.amount === null ? [] : [[x.category, x.amount]])));
  const outside = itemsOf(s, fromAccounts);
  return {
    basis,
    month,
    statements: open.statements
      .map((o) => ({ cardName: s.cards.find((card) => card.id === o.cardId)?.name ?? '', closesAt: o.closesAt }))
      .sort((a, b) => (a.closesAt < b.closesAt ? -1 : 1)),
    categories: categoryTotals(lines, chosen).map(({ category, ...total }) => ({ id: category, label: category === null ? NO_CATEGORY : categoryLabel(category), ...total })),
    people: peopleOf(s, lines, breakdown.thirdParties),
    totals: {
      spending: breakdown.spending, installments: breakdown.installments, thirdParties: breakdown.thirdPartyTotal, advance: open.advance,
      owed: cents(breakdown.total - open.advance),
    },
    transactions: itemsOf(s, lines),
    outsideCard: basis === 'month' || outside.length === 0 ? null : { total: add(...outside.map((t) => t.amount)), transactions: outside },
    categoryOptions: categoryOptions([...ceilings.map((x) => x.category), ...s.transactions.flatMap((t) => (t.category === null ? [] : [t.category]))]),
  };
}
