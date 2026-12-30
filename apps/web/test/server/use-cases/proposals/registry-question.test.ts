import { describe, expect, it } from 'vitest';
import { cents, civilDate } from '@dape/core';
import type { ReferenceMonth, Snapshot } from '@dape/core';
import { linkedInWords, matchesForScreen, registeredAs, registryAnswerSchema } from '@/server/use-cases/proposals/registry-question';
import type { ProposalData } from '@/server/validation/transaction-input';

const rent = { id: 'rent', description: 'Aluguel', amount: cents(80000), recurrence: 'monthly' as const, dueDay: 7, dueMonth: null, start: civilDate('2026-01-01'), end: null };
const s: Snapshot = { accounts: [], cards: [], reportedBalances: [], statements: [], transactions: [], installments: [], bills: [rent], incomes: [], receivables: [], debts: [] };
const data = (over: Partial<ProposalData> = {}): ProposalData => ({
  type: 'expense', amount: 80000, totalAmount: 80000, description: 'Pix', date: '2027-01-07', paymentMethodId: 'a', paymentMethodType: 'account', destinationId: null,
  installments: 1, interestPpm: null, category: null, reversedId: null, linkId: null, linkType: null, nicknameCounterpart: null, source: 'manual',
  kind: 'transaction', transactionProposalId: null, documentInstallment: null, statementMonth: null, ...over,
});

describe('registeredAs', () => {
  it('finds the registered bill', () => {
    expect(registeredAs(data(), s).map((m) => m.id)).toEqual(['rent']);
  });
  it('asks nothing about what is already linked, of someone else, in installments, a transfer or incomplete', () => {
    const others: Partial<ProposalData>[] = [
      { linkId: 'x', linkType: 'bill' }, { nicknameCounterpart: 'Irmão' }, { installments: 3 }, { documentInstallment: { number: 1, total: 3 } },
      { type: 'transfer' }, { amount: null, totalAmount: null }, { date: null },
    ];
    for (const over of others) expect(registeredAs(data(over), s)).toEqual([]);
  });
});

describe('registryAnswerSchema', () => {
  const id = 'c0000000-0000-4000-8000-000000000001';
  it('reads the answer of the screen', () => {
    expect(registryAnswerSchema.parse('apart')).toBe('apart');
    expect(registryAnswerSchema.parse({ id, reference_month: '2027-01' })).toEqual({ id, referenceMonth: '2027-01' });
    for (const bad of ['x', { id }, { id, reference_month: '2027-13' }, { id: 'x', reference_month: '2027-01' }]) expect(registryAnswerSchema.safeParse(bad).success).toBe(false);
  });
});

describe('what the user reads', () => {
  const match = { kind: 'bill' as const, id: 'rent', name: 'Aluguel', referenceMonth: '2027-01' as ReferenceMonth, amount: cents(80000), dueAt: civilDate('2027-01-07') };
  it('says what the link did', () => {
    expect(linkedInWords(match)).toBe('É o pagamento de Aluguel: a conta de janeiro fica paga e não conta duas vezes.');
    expect(linkedInWords({ ...match, kind: 'income', name: 'Salário' })).toBe('É a renda Salário de janeiro: não conta duas vezes.');
    expect(linkedInWords({ ...match, kind: 'income', name: null })).toBe('É a renda de janeiro que você cadastrou: não conta duas vezes.');
  });
  it('sends the matches in the format of the API', () => {
    expect(matchesForScreen([match])).toEqual([{ kind: 'bill', id: 'rent', name: 'Aluguel', reference_month: '2027-01', amount: 80000, due_at: '2027-01-07' }]);
  });
});
