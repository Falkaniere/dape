// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cents } from '@dape/core';
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => undefined }) }));
import { ReportBalance } from '@/components/money-screen/report-balance';
import { fakeSend } from '../first-run/support';

beforeEach(() => vi.stubGlobal('crypto', { randomUUID: () => 'chave-1' }));

async function report(text: string, props: Partial<Parameters<typeof ReportBalance>[0]> = {}) {
  const { send, calls } = fakeSend();
  const onChange = vi.fn();
  const user = userEvent.setup();
  render(<ReportBalance accountId="res" accountName="Reserva" send={send} onChange={onChange} {...props} />);
  await user.type(screen.getByLabelText('Saldo de hoje de Reserva'), text);
  await user.click(screen.getByRole('button', { name: 'Informar saldo' }));
  return { calls, onChange, user };
}

describe('ReportBalance', () => {
  it('sends the balance as text to the registry route', async () => {
    const { calls, onChange } = await report('1.000');
    expect(calls()).toEqual([{ url: '/api/registry/balances', body: { idempotency_key: 'chave-1', account_id: 'res', amount_text: '1.000', negative: false } }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Saldo atualizado.');
    expect(onChange).toHaveBeenCalled();
  });

  it('shows a friendly error', async () => {
    await report('abc', { send: fakeSend({ status: 422, body: { error: { message: 'Não entendi esse valor.' } } }).send, reserveNow: cents(300000) });
    expect(await screen.findByRole('alert')).toHaveTextContent('Não entendi esse valor.');
  });

  it('taking money from the reserve asks first and shows the new balance', async () => {
    const { calls, user } = await report('2.500', { reserveNow: cents(300000) });
    expect(calls()).toEqual([]);
    const question = screen.getByRole('group', { name: 'Tirar R$ 500 da reserva?' });
    expect(question).toHaveTextContent('O novo saldo dela será R$ 2.500. Hoje ela tem R$ 3.000.');
    await user.click(screen.getByRole('button', { name: 'Tirar da reserva' }));
    expect(calls()).toMatchObject([{ body: { amount_text: '2.500', negative: false } }]);
    expect(await screen.findByRole('status')).toHaveTextContent('Saldo atualizado.');
  });

  it('going back sends nothing and keeps what was typed', async () => {
    const { calls, user } = await report('2.500', { reserveNow: cents(300000) });
    await user.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.getByLabelText('Saldo de hoje de Reserva')).toHaveValue('2.500');
    expect(calls()).toEqual([]);
  });

  it('putting money in the reserve does not ask', async () => {
    const { calls } = await report('3.500', { reserveNow: cents(300000) });
    expect(calls()).toHaveLength(1);
  });
});
