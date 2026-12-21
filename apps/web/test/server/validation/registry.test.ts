import { describe, expect, it } from 'vitest';
import { civilDate } from '@dape/core';
import { validateRegistry } from '@/server/validation/registry';

const today = civilDate('2027-01-05');
const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const KEY = '01890000-0000-7000-8000-000000000001';
const v = (type: string, body: Record<string, unknown>) => validateRegistry(type, { idempotency_key: KEY, ...body }, today);

describe('validateRegistry', () => {
  it('account: applies the cash/position defaults by type', () => {
    const r = v('accounts', { name: 'Reserva', type: 'reserve' });
    expect(r).toMatchObject({ ok: true, value: { type: 'accounts', name: 'Reserva', account: 'reserve', inCash: false, inPosition: true } });
    expect(v('accounts', { name: 'Itaú', type: 'checking' })).toMatchObject({ ok: true, value: { inCash: true, inPosition: true } });
  });

  it('a card with closing_day 32 → 422 with a friendly message', () => {
    const r = v('cards', { name: 'Itaú', closing_day: 32, due_day: 10, payment_account_id: ACCOUNT });
    expect(r).toMatchObject({ ok: false, error: { field: 'closing_day' } });
    expect(JSON.stringify(r)).toContain('entre 1 e 31');
  });

  it('variable income without a floor → asks for the minimum', () => {
    const r = v('incomes', { type: 'variable', account_id: ACCOUNT });
    expect(r).toMatchObject({ ok: false, error: { field: 'floor_text', message: 'Qual o mínimo que você costuma receber?' } });
  });

  it('fixed income reads the amount in cents and requires the day', () => {
    const r = v('incomes', { type: 'fixed', amount_text: 'R$ 5.200', day: 5, account_id: ACCOUNT });
    expect(r).toMatchObject({ ok: true, value: { type: 'incomes', income: 'fixed', amount: 520000, day: 5, start: '2027-01-05' } });
    expect(v('incomes', { type: 'fixed', amount_text: '5200', account_id: ACCOUNT })).toMatchObject({ ok: false, error: { field: 'day' } });
  });

  it('variable income with floor 0 is accepted (a zero floor does not enter the projection)', () => {
    expect(v('incomes', { type: 'variable', floor_text: '0', account_id: ACCOUNT })).toMatchObject({ ok: true, value: { floor: 0 } });
  });

  it('an imprecise or ambiguous amount becomes a question, not a guess', () => {
    expect(v('bills', { description: 'Luz', amount_text: 'uns 80', recurrence: 'monthly', due_day: 18 })).toMatchObject({
      ok: false, error: { field: 'amount_text' },
    });
    const amb = v('bills', { description: 'Luz', amount_text: '84.90', recurrence: 'monthly', due_day: 18 });
    expect(JSON.stringify(amb)).toContain('84,90');
  });

  it('a yearly bill requires the month', () => {
    expect(v('bills', { description: 'IPVA', amount_text: '600', recurrence: 'yearly', due_day: 20 })).toMatchObject({ ok: false, error: { field: 'due_month' } });
    expect(v('bills', { description: 'IPVA', amount_text: '600', recurrence: 'yearly', due_day: 20, due_month: 3 })).toMatchObject({ ok: true });
  });

  it('debt: rate and payment are read by the core', () => {
    const r = v('debts', { type: 'revolving', creditor: 'Itaú', rate_text: '14,5% ao mês', planned_payment_text: '300', balance_text: '3.000' });
    expect(r).toMatchObject({ ok: true, value: { rate: 145000, plannedPayment: 30000, balance: 300000 } });
    expect(v('debts', { type: 'revolving', creditor: 'Itaú', rate_text: '12% ao ano' })).toMatchObject({ ok: false, error: { field: 'rate_text' } });
  });

  it('saldo informado aceita zero e negativo (cheque especial)', () => {
    expect(v('balances', { account_id: ACCOUNT, amount_text: '0' })).toMatchObject({ ok: true, value: { amount: 0 } });
    expect(v('balances', { account_id: ACCOUNT, amount_text: '150', negative: true })).toMatchObject({ ok: true, value: { amount: -15000 } });
    expect(v('balances', { amount_text: '150' })).toMatchObject({ ok: false });
    expect(v('balances', { account_id: ACCOUNT, debt_id: ACCOUNT, amount_text: '150' })).toMatchObject({ ok: false });
  });

  it('a body with user_id is rejected (strict schema)', () => {
    const r = v('accounts', { name: 'X', type: 'checking', user_id: '22222222-2222-4222-8222-222222222222' });
    expect(r).toMatchObject({ ok: false, error: { field: 'user_id' } });
  });

  it('idempotency_key is required and must be a UUID', () => {
    expect(validateRegistry('accounts', { name: 'X', type: 'checking' }, today)).toMatchObject({ ok: false, error: { field: 'idempotency_key' } });
    expect(validateRegistry('accounts', { name: 'X', type: 'checking', idempotency_key: 'abc' }, today)).toMatchObject({ ok: false });
  });

  it('arquivar e tipo desconhecido', () => {
    expect(v('archive', { type: 'debt', id: ACCOUNT })).toMatchObject({ ok: true, value: { target: 'debt' } });
    expect(v('archive', { type: 'account', id: ACCOUNT })).toMatchObject({ ok: true, value: { type: 'archive', target: 'account', id: ACCOUNT } });
    expect(v('banana', {})).toMatchObject({ ok: false, error: { field: 'type' } });
  });
});
