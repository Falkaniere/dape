// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DebtsStep } from '@/components/first-run/debts-step';
import { fakeSend } from './support';

const props = { accounts: [{ id: 'cc', name: 'Conta principal', balance: null, inCash: true }], today: '2027-01-05' };

describe('DebtsStep', () => {
  it('fixed installments become an installment expense from the next due date', async () => {
    const { send, calls } = fakeSend({ status: 201, body: { transaction_id: 't' } });
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<DebtsStep {...props} onChange={onChange} send={send} />);
    await user.type(screen.getByLabelText('O que é'), 'Empréstimo');
    await user.type(screen.getByLabelText('Valor de cada parcela'), '310');
    await user.type(screen.getByLabelText('Quantas parcelas faltam'), '9');
    fireEvent.change(screen.getByLabelText('Quando vence a próxima'), { target: { value: '2027-01-10' } });
    await user.click(screen.getByRole('button', { name: 'Salvar dívida' }));
    expect(calls()).toMatchObject([{ url: '/api/transactions', body: { amount_text: 'R$ 2.790,00', installments_text: '9', date_text: '10/01/2027', payment_method_id: 'cc' } }]);
    expect(onChange).toHaveBeenCalledOnce();
    expect(screen.getByLabelText('O que é')).toHaveValue('');
  });
  it('debt with interest goes to the registry with balance, rate and payment', async () => {
    const { send, calls } = fakeSend();
    const user = userEvent.setup();
    render(<DebtsStep {...props} onChange={() => undefined} send={send} />);
    await user.selectOptions(screen.getByLabelText('Que tipo de dívida é'), 'revolving');
    await user.type(screen.getByLabelText('Com quem é a dívida'), 'Banco X');
    await user.type(screen.getByLabelText('Quanto você deve hoje'), '3.000');
    await user.type(screen.getByLabelText('Juros por mês (%)'), '14,5');
    await user.type(screen.getByLabelText('Quanto você consegue pagar por mês'), '300');
    await user.click(screen.getByRole('button', { name: 'Salvar dívida' }));
    expect(calls()).toMatchObject([{ url: '/api/registry/debts', body: { type: 'revolving', rate_text: '14,5% ao mês' } }]);
  });
  it('a look-alike debt can be saved anyway', async () => {
    const { send, calls } = fakeSend({ status: 409, body: { error: { message: 'Parece que isso já foi lançado.' }, suspicions: ['x'] } }, { status: 201, body: { transaction_id: 't' } });
    const user = userEvent.setup();
    render(<DebtsStep {...props} onChange={() => undefined} send={send} />);
    await user.type(screen.getByLabelText('O que é'), 'Carnê');
    await user.type(screen.getByLabelText('Valor de cada parcela'), '90');
    await user.type(screen.getByLabelText('Quantas parcelas faltam'), '1');
    fireEvent.change(screen.getByLabelText('Quando vence a próxima'), { target: { value: '2027-01-10' } });
    await user.click(screen.getByRole('button', { name: 'Salvar dívida' }));
    await user.click(screen.getByRole('button', { name: 'É outra dívida, salvar mesmo assim' }));
    expect(calls()[1]).toMatchObject({ url: '/api/transactions', body: { confirm_anyway: true } });
  });
  it('an unreadable amount shows the message without calling the server', async () => {
    const { send, calls } = fakeSend();
    const user = userEvent.setup();
    render(<DebtsStep {...props} onChange={() => undefined} send={send} />);
    await user.type(screen.getByLabelText('O que é'), 'Carnê');
    await user.type(screen.getByLabelText('Valor de cada parcela'), 'uns 100');
    await user.type(screen.getByLabelText('Quantas parcelas faltam'), '2');
    fireEvent.change(screen.getByLabelText('Quando vence a próxima'), { target: { value: '2027-01-10' } });
    await user.click(screen.getByRole('button', { name: 'Salvar dívida' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Preciso do valor exato.');
    expect(calls()).toEqual([]);
  });
});
