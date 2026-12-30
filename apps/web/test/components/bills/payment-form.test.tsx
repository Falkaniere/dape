// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { civilDate } from '@dape/core';
import type { Payable } from '@dape/core';
import { PaymentForm } from '@/components/bills/payment-form';
import { TODAY, billsView, reais, reply } from '../../fixtures/bills-view';

const [power] = billsView.current.unpaid as [Payable];
const accounts = [{ id: 'cc', name: 'Conta Itaú', balanceDate: civilDate('2027-01-10') }, { id: 'nu', name: 'Conta Nu', balanceDate: TODAY }];

function show(responses: Response[], item = power) {
  const send = vi.fn(async () => responses.shift());
  const onSaved = vi.fn();
  const onSettled = vi.fn();
  render(<PaymentForm item={item} accounts={accounts} today={TODAY} send={send as never} onSaved={onSaved} onSettled={onSettled} />);
  return { onSaved, onSettled, sent: () => send.mock.calls.map((c) => JSON.parse((c as unknown as [string, RequestInit])[1].body as string) as Record<string, unknown>) };
}
const pay = () => userEvent.click(screen.getByRole('button', { name: 'Já paguei' }));

describe('PaymentForm', () => {
  it('comes filled: the expected amount, today and the first account', async () => {
    const { sent, onSaved } = show([reply(201, { transaction_id: 't' })]);
    await pay();
    expect(sent()).toMatchObject([{ kind: 'bill', id: 'Luz', reference_month: '2027-01', amount_text: '245,00', date: '2027-01-13', account_id: 'cc', confirm_anyway: false }]);
    expect(onSaved).toHaveBeenCalledWith('t', false);
  });
  it('sends what really happened, and says what it does to the balance', async () => {
    const { sent } = show([reply(201, { transaction_id: 't' })]);
    expect(screen.getByText('Sai do saldo de Conta Itaú.')).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Quanto você pagou'));
    await userEvent.type(screen.getByLabelText('Quanto você pagou'), '251,30');
    fireEvent.change(screen.getByLabelText('Em que dia'), { target: { value: '2027-01-09' } });
    expect(screen.getByText(/^O saldo de Conta Itaú foi informado em 10 de janeiro/)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('De qual conta saiu'), 'nu');
    await pay();
    expect(sent()).toMatchObject([{ amount_text: '251,30', date: '2027-01-09', account_id: 'nu' }]);
  });
  it('a statement comes with its own account and warns when it is not paid in full', async () => {
    show([], { ...power, kind: 'statement', id: 'f', name: 'Nubank', amount: reais(700), accountId: 'nu' });
    expect(screen.getByRole('heading', { name: 'Fatura Nubank: já pagou?' })).toBeInTheDocument();
    expect(screen.getByLabelText('De qual conta saiu')).toHaveValue('nu');
    await userEvent.clear(screen.getByLabelText('Quanto você pagou'));
    await userEvent.type(screen.getByLabelText('Quanto você pagou'), '500');
    expect(screen.getByRole('radio', { name: 'Paguei só uma parte' })).toBeChecked();
    expect(screen.getByText(/^Ficam R\$ 200 em aberto/)).toBeInTheDocument();
  });
  it('sends whether a smaller payment settled the statement, only when it is smaller', async () => {
    const { sent } = show([reply(500), reply(500), reply(201, { transaction_id: 't' })], { ...power, kind: 'statement', id: 'f', name: 'Nubank', amount: reais(700) });
    await pay();
    expect(screen.queryByRole('radio')).toBeNull();
    await userEvent.clear(screen.getByLabelText('Quanto você pagou'));
    await userEvent.type(screen.getByLabelText('Quanto você pagou'), '500');
    await pay();
    await userEvent.click(screen.getByRole('radio', { name: 'Quitei: o banco cobrou só isso' }));
    expect(screen.getByText(/^A fatura fica quitada/)).toBeInTheDocument();
    await pay();
    expect(sent().map((b) => b['settles'])).toEqual([undefined, false, true]);
  });
  it('a partly paid statement can be closed without another payment', async () => {
    const { onSettled, sent } = show([reply(200)], { ...power, kind: 'statement', id: 'f', name: 'Nubank', amount: reais(200), alreadyPaid: reais(500), canSettle: true });
    await userEvent.click(screen.getByRole('button', { name: 'Não falta mais nada nesta fatura' }));
    expect(sent()).toEqual([{ id: 'f', settled: true }]);
    expect(onSettled).toHaveBeenCalledOnce();
  });
  it('a similar transaction is shown first; changing something checks again', async () => {
    const { sent, onSaved } = show([reply(409, { suspicions: ['"Pix energia"'] }), reply(409, { suspicions: ['"Pix energia"'] }), reply(201, { transaction_id: 't' })]);
    await pay();
    expect(await screen.findByRole('alert')).toHaveTextContent('Pix energia');
    await userEvent.type(screen.getByLabelText('Quanto você pagou'), '0');
    await pay();
    await userEvent.click(await screen.findByRole('button', { name: 'É outro, anotar mesmo assim' }));
    expect(sent().map((b) => b['confirm_anyway'])).toEqual([false, false, true]);
    expect(new Set(sent().map((b) => b['idempotency_key'])).size).toBe(1);
    expect(onSaved).toHaveBeenCalledOnce();
  });
  it('says why it was refused, and tells a repeated save apart', async () => {
    const { onSaved } = show([reply(422, { error: { message: 'Essa fatura fechou em 03/01/2027.' } }), reply(200, { transaction_id: 't', repeated: true })]);
    await pay();
    expect(await screen.findByRole('alert')).toHaveTextContent('Essa fatura fechou');
    await pay();
    expect(onSaved).toHaveBeenCalledWith('t', true);
  });
});
