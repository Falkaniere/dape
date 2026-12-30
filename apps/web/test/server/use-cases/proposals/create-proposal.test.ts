import { describe, expect, it } from 'vitest';
import { cents, civilDate } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { createProposal } from '@/server/use-cases/proposals/create-proposal';
import type { TransactionInput } from '@/server/validation/transaction-input';
import type { NewProposal } from '@/server/ports/proposals-repository';
import type { Tx } from '@/server/ports/db-transaction-executor';

const TX = {} as Tx;
const ACCOUNT = 'c0000000-0000-4000-8000-000000000001';
const CARD = 'c0000000-0000-4000-8000-000000000002';
const OTHER_USER = 'f0000000-0000-4000-8000-0000000000ff';

function snapshot(): Snapshot {
  return {
    accounts: [{ id: ACCOUNT, name: 'Conta Itaú', type: 'checking', inCash: true, inPosition: true }],
    reportedBalances: [], statements: [], installments: [], bills: [], incomes: [], receivables: [], debts: [],
    cards: [{ id: CARD, name: 'Itaú Visa', closingDay: 3, dueDay: 10, paymentAccountId: ACCOUNT, archived: false }],
    transactions: [],
  };
}

function build(s: Snapshot = snapshot()) {
  const saved: NewProposal[] = [];
  let n = 0;
  const dep = {
    repo: { insert: async (_tx: Tx, p: NewProposal) => void saved.push(p) },
    snapshot: { load: async () => ({ snapshot: s, dataVersion: 1 }) },
    clock: { today: () => civilDate('2027-01-05'), now: () => new Date('2027-01-05T12:00:00Z') },
    ids: () => `prop-${++n}`,
  };
  return { dep, saved };
}

const input = (over: Partial<TransactionInput> = {}): TransactionInput => ({
  type: 'expense', amount_text: '84,90', description: 'Mercado', date_text: null, payment_method_id: ACCOUNT, destination_id: null,
  installments_text: null, interest_text: null, category: null, reversed_transaction_id: null, link_id: null, nickname_counterpart: null, ...over,
});

describe('createProposal', () => {
  it('"84,90" with a payment method set → pending, with the summary formatted by the core', async () => {
    const { dep, saved } = build();
    const r = await createProposal(dep, TX, input(), 'chat');
    expect(r).toMatchObject({ proposal_id: 'prop-1', status: 'pending', missing: [], summary: 'R$ 84,90 · Mercado · hoje · Conta Itaú' });
    expect(saved).toHaveLength(1);
    expect(saved[0]?.missingFields).toEqual([]);
    expect(saved[0]?.data).toMatchObject({ amount: 8490, totalAmount: 8490, date: '2027-01-05', paymentMethodId: ACCOUNT, paymentMethodType: 'account', source: 'chat' });
  });

  it('"uns 80" → needs_data, asking for the exact amount (and storing no guess)', async () => {
    const { dep, saved } = build();
    const r = await createProposal(dep, TX, input({ amount_text: 'uns 80' }), 'chat');
    expect(r.status).toBe('needs_data');
    expect(r.missing).toEqual([{ field: 'amount', question: 'Preciso do valor exato. Qual é, certinho?' }]);
    expect(saved[0]?.missingFields).toEqual(['amount']);
    expect((saved[0]?.data as { amount: number | null }).amount).toBeNull();
  });

  it('"84.90" is ambiguous → asks with an example', async () => {
    const r = await createProposal(build().dep, TX, input({ amount_text: '84.90' }), 'chat');
    expect(r.missing[0]?.field).toBe('amount');
    expect(r.missing[0]?.question).toContain('84,90');
  });

  it('payment_method_id of another user and a nonexistent one give EXACTLY the same answer', async () => {
    const a = await createProposal(build().dep, TX, input({ payment_method_id: OTHER_USER }), 'chat');
    const b = await createProposal(build().dep, TX, input({ payment_method_id: 'a0000000-0000-4000-8000-000000000000' }), 'chat');
    expect(a.status).toBe('needs_data');
    expect(a.missing).toEqual([{ field: 'paymentMethod', question: 'Foi em qual conta ou cartão?' }]);
    expect({ ...a, proposal_id: '' }).toEqual({ ...b, proposal_id: '' });
  });

  it('without a payment method → asks for the payment method', async () => {
    const r = await createProposal(build().dep, TX, input({ payment_method_id: null }), 'chat');
    expect(r.missing).toEqual([{ field: 'paymentMethod', question: 'Foi em qual conta ou cartão?' }]);
  });

  it('10x on the card: the effects cite the right statement and due date and the installments', async () => {
    const { dep, saved } = build();
    const r = await createProposal(dep, TX, input({ amount_text: '1.800', description: 'TV', payment_method_id: CARD, installments_text: '10x' }), 'chat');
    expect(r.status).toBe('pending');
    expect(r.summary).toBe('R$ 1.800,00 em 10x · TV · hoje · Itaú Visa');
    expect(r.effects).toEqual([
      'Entra na fatura de fevereiro de 2027, que vence em 10/02/2027.',
      '10 parcelas de R$ 180,00, de fevereiro de 2027 a novembro de 2027, sem juros.',
      'Não sai dinheiro da conta agora: o cartão só debita no vencimento da fatura.',
    ]);
    expect(saved[0]?.data).toMatchObject({ amount: 180000, totalAmount: 180000, installments: 10, paymentMethodType: 'card' });
  });

  it('with interest: the total comes from the core\'s Price table', async () => {
    const r = await createProposal(build().dep, TX, input({ amount_text: '1.800', payment_method_id: CARD, installments_text: '10x', interest_text: '1,99% ao mês' }), 'chat');
    expect(r.effects[1]).toBe('10 parcelas de R$ 200,28, de fevereiro de 2027 a novembro de 2027, com juros de 1,99% ao mês (total R$ 2.002,80).');
  });

  it('up to the day of the reported balance, says that the balance stays instead of "sai da conta"', async () => {
    const s = { ...snapshot(), reportedBalances: [{ accountId: ACCOUNT, debtId: null, date: civilDate('2027-01-05'), amount: cents(1000) }] };
    expect((await createProposal(build(s).dep, TX, input(), 'manual')).effects).toEqual([expect.stringContaining('fica como está')]);
    expect((await createProposal(build(s).dep, TX, input({ type: 'income' }), 'manual')).effects).toEqual([expect.stringContaining('essa entrada já tinha caído')]);
    expect((await createProposal(build().dep, TX, input(), 'manual')).effects).toEqual(['Sai da conta Conta Itaú em 05/01/2027.']);
  });

  it('an installment expense on an account lists the monthly outflows', async () => {
    const r = await createProposal(build().dep, TX, input({ amount_text: '300', payment_method_id: ACCOUNT, installments_text: '3x', date_text: '05/01' }), 'chat');
    expect(r.effects[0]).toBe('Sai da conta Conta Itaú em 3 parcelas de R$ 100,00, a primeira em 05/01/2027.');
  });

  it('invalid installments → asks', async () => {
    const r = await createProposal(build().dep, TX, input({ installments_text: '0x' }), 'chat');
    expect(r.missing[0]?.field).toBe('installments');
  });

  it('a date I don\'t understand → asks; "ontem" becomes the right date', async () => {
    const bad = await createProposal(build().dep, TX, input({ date_text: 'semana passada' }), 'chat');
    expect(bad.missing[0]).toEqual({ field: 'date', question: 'Em que dia foi?' });
    const { dep, saved } = build();
    const ok = await createProposal(dep, TX, input({ date_text: 'ontem' }), 'chat');
    expect(ok.summary).toContain('ontem');
    expect((saved[0]?.data as { date: string }).date).toBe('2027-01-04');
  });

  it('nickname_counterpart also creates a dateless receivables proposal', async () => {
    const { dep, saved } = build();
    const r = await createProposal(dep, TX, input({ amount_text: '200', description: 'Presente', payment_method_id: CARD, nickname_counterpart: 'Maria' }), 'chat');
    expect(saved).toHaveLength(2);
    expect(saved[1]?.data).toMatchObject({ kind: 'receivables', nicknameCounterpart: 'Maria', amount: 20000, transactionProposalId: 'prop-1' });
    expect(r.effects.join(' ')).toContain('Maria');
    expect(r.effects.join(' ')).toContain('sem data combinada');
    expect(r.proposal_id).toBe('prop-1');
  });

  it('a likely duplicate is flagged and the proposal points to the suspect transaction', async () => {
    const s = snapshot();
    s.transactions.push({
      id: 'l-antigo', type: 'expense', amount: cents(8490), totalAmount: cents(8490), date: civilDate('2027-01-04'), accountId: ACCOUNT,
      cardId: null, destinationAccountId: null, statementId: null, debtId: null, billId: null, referenceMonth: null, incomeId: null,
      receivableId: null, reversedId: null, nInstallments: 1, source: 'manual', externalId: null, category: null, counterpart: null, description: 'Mercado',
    });
    const { dep, saved } = build(s);
    const r = await createProposal(dep, TX, input(), 'pdf');
    expect(r.duplicate_suspicions).toEqual(['Parece com "Mercado" de R$ 84,90 em 04/01/2027.']);
    expect(saved[0]?.suspectedDuplicateOf).toBe('l-antigo');
  });

  it('a reversal requires the original transaction (and resolves only among the user\'s own)', async () => {
    const r = await createProposal(build().dep, TX, input({ type: 'reversal', reversed_transaction_id: OTHER_USER }), 'chat');
    expect(r.missing).toEqual([{ field: 'reverses_transaction', question: 'Qual compra você quer estornar?' }]);
  });

  it('a statement payment requires the link to the statement', async () => {
    const r = await createProposal(build().dep, TX, input({ type: 'statement_payment', link_id: null }), 'chat');
    expect(r.missing.map((f) => f.field)).toContain('link');
  });

  it('says when a statement payment is only a part of it', async () => {
    const statement = 'd0000000-0000-4000-8000-000000000001';
    const s = { ...snapshot(), statements: [{ id: statement, cardId: CARD, referenceMonth: '2027-01', closesAt: civilDate('2027-01-03'), dueAt: civilDate('2027-01-11'), reportedTotal: null }], transactions: [
      { id: 'p', type: 'expense', cardId: CARD, accountId: null, date: civilDate('2027-01-02'), amount: cents(70000), totalAmount: cents(70000), nInstallments: 1, counterpart: null, category: null, statementId: null },
    ] } as unknown as Snapshot;
    const effects = async (amount_text: string) => (await createProposal(build(s).dep, TX, input({ type: 'statement_payment', link_id: statement, amount_text }), 'chat')).effects;
    expect(await effects('500')).toEqual(['Paga parte da fatura de janeiro de 2027: R$ 200,00 continuam em aberto. Não é uma despesa nova.']);
    const onClosingDay = await createProposal(build(s).dep, TX, input({ type: 'statement_payment', link_id: statement, amount_text: '500', date_text: '03/01/2027' }), 'chat');
    expect(onClosingDay.effects.join(' ')).toContain('R$ 200,00 continuam em aberto');
    const settled = { ...s, statements: s.statements.map((f) => ({ ...f, reportedTotal: cents(70000) })), transactions: [...s.transactions, { id: 'f', type: 'statement_payment', statementId: statement, date: civilDate('2027-01-04'), totalAmount: cents(70000) }] } as unknown as Snapshot;
    const late = await createProposal(build(settled).dep, TX, input({ payment_method_id: CARD, date_text: '02/01/2027' }), 'chat');
    expect(late.effects.join(' ')).toContain('Essa fatura já está paga no app');
    expect(await effects('700')).toEqual(['Paga a fatura de janeiro de 2027: não é uma despesa nova.']);
  });

  it('a transfer requires a destination account', async () => {
    const r = await createProposal(build().dep, TX, input({ type: 'transfer', destination_id: null }), 'chat');
    expect(r.missing.map((f) => f.field)).toContain('destination');
  });

  it('income only on an account (a card does not receive)', async () => {
    const r = await createProposal(build().dep, TX, input({ type: 'income', payment_method_id: CARD }), 'chat');
    expect(r.missing.map((f) => f.field)).toContain('paymentMethod');
  });
});
