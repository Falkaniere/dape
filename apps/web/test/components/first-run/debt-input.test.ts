import { describe, expect, it } from 'vitest';
import { growingDebtInput, installmentPlanInput } from '@/components/first-run/debt-input';

const plan = { description: 'Empréstimo', amount: '310', remaining: '9', nextDue: '2027-01-10', accountId: 'cc', today: '2027-01-05' };
const debt = { type: 'revolving' as const, creditor: 'Banco X', balance: '3.000', rate: '14,5', payment: '300' };

describe('installmentPlanInput', () => {
  it('sends the total in cents-exact text, from the next due date', () => {
    expect(installmentPlanInput({ ...plan, amount: '310,33' })).toMatchObject({
      ok: true, url: '/api/transactions',
      body: { type: 'expense', amount_text: 'R$ 2.792,97', installments_text: '9', date_text: '10/01/2027', payment_method_id: 'cc', category: 'debts' },
    });
  });
  it.each([
    [{ amount: 'uns 300' }, 'Preciso do valor exato.'],
    [{ amount: 'abc' }, 'Não entendi esse valor.'],
    [{ amount: '90000000000000' }, 'Não entendi esse valor.'],
    [{ remaining: '121' }, 'Use um número de 1 a 120.'],
    [{ nextDue: '' }, 'Em que dia vence a próxima parcela?'],
    [{ nextDue: '2027-01-05' }, 'depois de hoje'],
  ])('refuses %o', (change, message) => {
    const r = installmentPlanInput({ ...plan, ...change });
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining(message) });
  });
});

describe('growingDebtInput', () => {
  it.each([['14,5', '14,5% ao mês'], ['14,5%', '14,5% ao mês'], ['2% ao ano', '2% ao ano']])('reads the rate %s as %s', (rate, text) => {
    expect(growingDebtInput({ ...debt, rate })).toMatchObject({
      ok: true, url: '/api/registry/debts', body: { type: 'revolving', creditor: 'Banco X', balance_text: '3.000', planned_payment_text: '300', rate_text: text },
    });
  });
  it.each([{ balance: '  ' }, { payment: ' ' }])('refuses a blank field %o', (change) => {
    expect(growingDebtInput({ ...debt, ...change })).toMatchObject({ ok: false });
  });
  it.each(['0', '0%', '0,00'])('without interest (%s), points to the fixed installments', (rate) => {
    expect(growingDebtInput({ ...debt, rate })).toMatchObject({ ok: false, message: expect.stringContaining('Parcelas fixas') });
  });
});
