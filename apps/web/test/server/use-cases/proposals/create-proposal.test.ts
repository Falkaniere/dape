import { describe, expect, it } from 'vitest';
import { cents, dateCivil } from '@dape/core';
import type { Snapshot } from '@dape/core';
import { createProposal } from '@/server/use-cases/proposals/create-proposal';
import type { InputEntry } from '@/server/validation/input-entry';
import type { NewProposal } from '@/server/ports/repository-proposals';
import type { Tx } from '@/server/ports/executor-transactional';

const TX = {} as Tx;
const Account = 'c0000000-0000-4000-8000-000000000001';
const Card = 'c0000000-0000-4000-8000-000000000002';
const OTHER_USER = 'f0000000-0000-4000-8000-0000000000ff';

function snapshot(): Snapshot {
  return {
    accounts: [{ id: Account, name: 'Conta Itaú', type: 'checking', entersInCash: true, entersInPosition: true }],
    balancesProvided: [], invoices: [], installments: [], commitments: [], incomes: [], receivable: [], debts: [],
    cards: [{ id: Card, name: 'Itaú Visa', dayClosing: 3, dayDueDate: 10, accountPaymentId: Account }],
    entries: [],
  };
}

function build(s: Snapshot = snapshot()) {
  const recorded: NewProposal[] = [];
  let n = 0;
  const dep = {
    repo: { insert: async (_tx: Tx, p: NewProposal) => void recorded.push(p) },
    snapshot: { load: async () => ({ snapshot: s, versionData: 1 }) },
    clock: { today: () => dateCivil('2027-01-05'), now: () => new Date('2027-01-05T12:00:00Z') },
    ids: () => `prop-${++n}`,
  };
  return { dep, recorded };
}

const input = (about: Partial<InputEntry> = {}): InputEntry => ({
  type: 'expense', value_text: '84,90', description: 'Mercado', date_text: null, method_id: Account, destination_id: null,
  installments_text: null, interest_text: null, category: null, reverses_entry_id: null, link_id: null, counterparty_nickname: null, ...about,
});

describe('createProposal', () => {
  it('"84,90" with a defined method → pending, with the summary formatted by the core', async () => {
    const { dep, recorded } = build();
    const r = await createProposal(dep, TX, input(), 'chat');
    expect(r).toMatchObject({ proposal_id: 'prop-1', status: 'pending', missing: [], summary: 'R$ 84,90 · Mercado · hoje · Conta Itaú' });
    expect(recorded).toHaveLength(1);
    expect(recorded[0]?.fieldsMissing).toEqual([]);
    expect(recorded[0]?.data).toMatchObject({ value: 8490, valueTotal: 8490, date: '2027-01-05', methodId: Account, methodType: 'account', source: 'chat' });
  });

  it('"uns 80" → missing_data, asking for the exact value (and does not save a guess)', async () => {
    const { dep, recorded } = build();
    const r = await createProposal(dep, TX, input({ value_text: 'uns 80' }), 'chat');
    expect(r.status).toBe('data_needs');
    expect(r.missing).toEqual([{ field: 'value', question: 'Preciso do valor exato. Qual é, certinho?' }]);
    expect(recorded[0]?.fieldsMissing).toEqual(['value']);
    expect((recorded[0]?.data as { value: number | null }).value).toBeNull();
  });

  it('"84.90" is ambiguous → asks with an example', async () => {
    const r = await createProposal(build().dep, TX, input({ value_text: '84.90' }), 'chat');
    expect(r.missing[0]?.field).toBe('value');
    expect(r.missing[0]?.question).toContain('84,90');
  });

  it('another user\'s method_id and a nonexistent method_id give EXACTLY the same answer', async () => {
    const a = await createProposal(build().dep, TX, input({ method_id: OTHER_USER }), 'chat');
    const b = await createProposal(build().dep, TX, input({ method_id: 'a0000000-0000-4000-8000-000000000000' }), 'chat');
    expect(a.status).toBe('data_needs');
    expect(a.missing).toEqual([{ field: 'method', question: 'Foi em qual conta ou cartão?' }]);
    expect({ ...a, proposal_id: '' }).toEqual({ ...b, proposal_id: '' });
  });

  it('without a method → asks for the method', async () => {
    const r = await createProposal(build().dep, TX, input({ method_id: null }), 'chat');
    expect(r.missing).toEqual([{ field: 'method', question: 'Foi em qual conta ou cartão?' }]);
  });

  it('10x on the card: the effects cite the correct invoice and due date and the installments', async () => {
    const { dep, recorded } = build();
    const r = await createProposal(dep, TX, input({ value_text: '1.800', description: 'TV', method_id: Card, installments_text: '10x' }), 'chat');
    expect(r.status).toBe('pending');
    expect(r.summary).toBe('R$ 1.800,00 em 10x · TV · hoje · Itaú Visa');
    expect(r.effects).toEqual([
      'Entra na fatura de fevereiro de 2027, que vence em 10/02/2027.',
      '10 parcelas de R$ 180,00, de fevereiro de 2027 a novembro de 2027, sem juros.',
      'Não sai dinheiro da conta agora: o cartão só debita no vencimento da fatura.',
    ]);
    expect(recorded[0]?.data).toMatchObject({ value: 180000, valueTotal: 180000, installments: 10, methodType: 'card' });
  });

  it('with interest: the total comes from the core\'s Price table', async () => {
    const r = await createProposal(build().dep, TX, input({ value_text: '1.800', method_id: Card, installments_text: '10x', interest_text: '1,99% ao mês' }), 'chat');
    expect(r.effects[1]).toBe('10 parcelas de R$ 200,28, de fevereiro de 2027 a novembro de 2027, com juros de 1,99% ao mês (total R$ 2.002,80).');
  });

  it('an installment expense on an account lists the monthly outflows', async () => {
    const r = await createProposal(build().dep, TX, input({ value_text: '300', method_id: Account, installments_text: '3x', date_text: '05/01' }), 'chat');
    expect(r.effects[0]).toBe('Sai da conta Conta Itaú em 3 parcelas de R$ 100,00, a primeira em 05/01/2027.');
  });

  it('invalid installments → asks', async () => {
    const r = await createProposal(build().dep, TX, input({ installments_text: '0x' }), 'chat');
    expect(r.missing[0]?.field).toBe('installments');
  });

  it('a date I do not understand → asks; "ontem" becomes the right date', async () => {
    const bad = await createProposal(build().dep, TX, input({ date_text: 'semana passada' }), 'chat');
    expect(bad.missing[0]).toEqual({ field: 'date', question: 'Em que dia foi?' });
    const { dep, recorded } = build();
    const ok = await createProposal(dep, TX, input({ date_text: 'ontem' }), 'chat');
    expect(ok.summary).toContain('ontem');
    expect((recorded[0]?.data as { date: string }).date).toBe('2027-01-04');
  });

  it('counterparty_nickname also creates a receivable proposal without a date', async () => {
    const { dep, recorded } = build();
    const r = await createProposal(dep, TX, input({ value_text: '200', description: 'Presente', method_id: Card, counterparty_nickname: 'Maria' }), 'chat');
    expect(recorded).toHaveLength(2);
    expect(recorded[1]?.data).toMatchObject({ kind: 'receivable', counterpartyNickname: 'Maria', value: 20000, entryIdProposal: 'prop-1' });
    expect(r.effects.join(' ')).toContain('Maria');
    expect(r.effects.join(' ')).toContain('sem data combinada');
    expect(r.proposal_id).toBe('prop-1');
  });

  it('a probable duplicate is flagged and the proposal points to the suspect entry', async () => {
    const s = snapshot();
    s.entries.push({
      id: 'l-old', type: 'expense', value: cents(8490), valueTotal: cents(8490), date: dateCivil('2027-01-04'), accountId: Account,
      cardId: null, accountDestinationId: null, invoiceId: null, debtId: null, commitmentId: null, period: null, incomeId: null,
      receivableId: null, reversesId: null, nInstallments: 1, source: 'manual', idExternal: null, description: 'Mercado',
    });
    const { dep, recorded } = build(s);
    const r = await createProposal(dep, TX, input(), 'pdf');
    expect(r.suspicious_duplicate).toEqual(['Parece com "Mercado" de R$ 84,90 em 04/01/2027.']);
    expect(recorded[0]?.suspiciousDuplicateOf).toBe('l-old');
  });

  it('a reversal requires the original entry (and resolves only among the user\'s own)', async () => {
    const r = await createProposal(build().dep, TX, input({ type: 'reversal', reverses_entry_id: OTHER_USER }), 'chat');
    expect(r.missing).toEqual([{ field: 'reverses_entry', question: 'Qual compra você quer estornar?' }]);
  });

  it('an invoice payment requires the link to the invoice', async () => {
    const r = await createProposal(build().dep, TX, input({ type: 'payment_invoice', link_id: null }), 'chat');
    expect(r.missing.map((f) => f.field)).toContain('link');
  });

  it('a transfer requires a destination account', async () => {
    const r = await createProposal(build().dep, TX, input({ type: 'transfer', destination_id: null }), 'chat');
    expect(r.missing.map((f) => f.field)).toContain('destination');
  });

  it('income only on an account (a card does not receive)', async () => {
    const r = await createProposal(build().dep, TX, input({ type: 'revenue', method_id: Card }), 'chat');
    expect(r.missing.map((f) => f.field)).toContain('method');
  });
});
