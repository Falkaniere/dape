import { describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import type { ReferenceMonth, Snapshot } from '@dape/core';
import { createProposal } from '@/server/use-cases/proposals/create-proposal';
import { confirmProposal } from '@/server/use-cases/proposals/confirm-proposal';
import type { ConfirmationDependencies } from '@/server/use-cases/proposals/confirm-proposal';
import type { NewProposal } from '@/server/ports/proposals-repository';
import type { NewInstallment, NewTransaction } from '@/server/ports/transactions-repository';
import type { TransactionInput } from '@/server/validation/transaction-input';
import type { Tx } from '@/server/ports/db-transaction-executor';

const TX = {} as Tx;
const ACCOUNT = 'c0000000-0000-4000-8000-000000000001';
const CARD = 'c0000000-0000-4000-8000-000000000002';
const clock = { today: () => civilDate('2027-01-05'), now: () => new Date('2027-01-05T12:00:00Z') };

function snapshot(extra: Partial<Snapshot> = {}): Snapshot {
  return {
    accounts: [{ id: ACCOUNT, name: 'Conta', type: 'checking', inCash: true, inPosition: true }],
    cards: [{ id: CARD, name: 'Visa', closingDay: 3, dueDay: 10, paymentAccountId: ACCOUNT, archived: false }],
    reportedBalances: [], statements: [], transactions: [], installments: [], bills: [], incomes: [], receivables: [], debts: [], ...extra,
  };
}

const line: TransactionInput = {
  type: 'expense', amount_text: '100,00', description: 'Loja PARC 03/10', date_text: '05/11', payment_method_id: CARD, destination_id: null,
  installments_text: null, interest_text: null, category: null, reversed_transaction_id: null, link_id: null, nickname_counterpart: null,
};
const context = { documentInstallment: { number: 3, total: 10 }, statementMonth: '2027-01' as ReferenceMonth };

async function propose(input = line, ctx: Parameters<typeof createProposal>[4] = context, s = snapshot()) {
  const saved: NewProposal[] = [];
  const r = await createProposal(
    { repo: { insert: async (_t, p) => void saved.push(p) }, snapshot: { load: async () => ({ snapshot: s, dataVersion: 1 }) }, clock, ids: () => 'p1' },
    TX, input, 'pdf', ctx,
  );
  return { r, saved };
}

async function confirm(data: unknown, s = snapshot()) {
  const inserted: { l: NewTransaction; p: NewInstallment[] }[] = [];
  let n = 0;
  const dep: ConfirmationDependencies = {
    proposals: {
      lock: async () => ({ id: 'p1', status: 'pending', data, missingFields: [], transactionId: null }) as never,
      markConfirmed: async () => undefined, discard: async () => undefined, siblingReceivables: async () => [], insert: async () => undefined,
    },
    transactions: {
      insert: async (_t, l, p) => void inserted.push({ l, p }), changeCategory: async () => true, setReportedTotal: async () => undefined, forgetReportedTotalOf: async () => undefined, undo: async () => 'undone',
      findOrCreateCounterpart: async () => 'x', insertReceivable: async () => undefined,
    },
    snapshot: { load: async () => ({ snapshot: s, dataVersion: 1 }) }, clock, ids: () => `id-${++n}`,
  };
  const r = await confirmProposal(dep, TX, 'p1', { confirmAnyway: false });
  return { r, inserted };
}

describe('installment line of a card statement', () => {
  it('proposes what is left of the purchase, with the printed amount per installment', async () => {
    const { r, saved } = await propose();
    expect(saved[0]?.data).toMatchObject({ amount: 80000, totalAmount: 80000, installments: 10, statementMonth: '2027-01' });
    expect(r.effects).toContain('8 parcelas de R$ 100,00, de janeiro de 2027 a agosto de 2027.');
    expect(r.effects[0]).toBe('Parcela 3 de 10 na fatura de janeiro de 2027.');
  });

  it('on confirmation, installment 3 lands on the statement of the document and the next ones follow', async () => {
    const { saved } = await propose();
    const { inserted } = await confirm(saved[0]?.data);
    const months = inserted[0]!.p.map((p) => `${p.number}:${p.referenceMonth}`);
    expect(months).toHaveLength(8);
    expect(months[0]).toBe('3:2027-01');
    expect(months[7]).toBe('10:2027-08');
    expect(inserted[0]!.l).toMatchObject({ amount: 80000, totalAmount: 80000, installments: 10 });
    expect(new Set(inserted[0]!.p.map((p) => p.amount))).toEqual(new Set([10000]));
  });

  it('a purchase without installments also lands on the statement of the document', async () => {
    const { saved } = await propose({ ...line, date_text: '04/01' }, { statementMonth: '2027-01' as ReferenceMonth });
    const { inserted } = await confirm(saved[0]?.data);
    expect(inserted[0]!.p.map((p) => p.referenceMonth)).toEqual(['2027-01']);
  });

  it('without the statement month, counts from the statement of the purchase date', async () => {
    const { saved } = await propose(line, { documentInstallment: context.documentInstallment });
    const { inserted } = await confirm(saved[0]?.data);
    expect(inserted[0]!.p[0]).toMatchObject({ number: 3, referenceMonth: '2027-02' });
  });

  it('the same purchase on the next statement is pointed out as already recorded', async () => {
    const s = snapshot({
      transactions: [{ id: 't1', cardId: CARD, accountId: null, totalAmount: 100000, date: civilDate('2026-11-05'), description: 'Loja', source: 'pdf', externalId: null } as never],
      installments: [{ transactionId: 't1', number: 4, total: 10, amount: 10000, statementId: null, dueAt: null, referenceMonth: '2027-02' } as never],
    });
    const { r } = await propose({ ...line, description: 'Loja PARC 04/10' }, { documentInstallment: { number: 4, total: 10 }, statementMonth: '2027-02' as ReferenceMonth }, s);
    expect(r.duplicate_suspicions[0]).toContain('Essa parcela já está lançada');
  });

  it('on an account statement the line stays a single expense', async () => {
    const { saved } = await propose({ ...line, payment_method_id: ACCOUNT });
    expect(saved[0]?.data).toMatchObject({ amount: 10000, totalAmount: 10000, installments: 1 });
  });
});
