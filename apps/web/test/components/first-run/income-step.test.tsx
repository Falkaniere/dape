// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IncomeStep } from '@/components/first-run/income-step';
import { fakeSend } from './support';

const ACCOUNT = { id: 'cc', name: 'Conta principal', balance: null, inCash: true };

describe('IncomeStep', () => {
  it('the first income creates the account and lands in it', async () => {
    const { send, calls } = fakeSend({ status: 201, body: { id: 'acc' } }, { status: 201, body: { id: 'inc' } });
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<IncomeStep accounts={[]} onChange={onChange} send={send} />);
    await user.type(screen.getByLabelText('Quanto cai na conta'), '5.200');
    await user.type(screen.getByLabelText('Em que dia do mês'), '5');
    await user.click(screen.getByRole('button', { name: 'Salvar renda' }));
    expect(calls()).toMatchObject([
      { url: '/api/registry/accounts', body: { name: 'Conta principal', type: 'checking' } },
      { url: '/api/registry/incomes', body: { type: 'fixed', account_id: 'acc', amount_text: '5.200', day: 5 } },
    ]);
    expect(onChange).toHaveBeenCalledOnce();
    expect(screen.getByLabelText('Quanto cai na conta')).toHaveValue('');
  });
  it('without income, creates only the account', async () => {
    const { send, calls } = fakeSend();
    const user = userEvent.setup();
    render(<IncomeStep accounts={[]} onChange={() => undefined} send={send} />);
    await user.selectOptions(screen.getByLabelText('Como você recebe'), 'none');
    await user.click(screen.getByRole('button', { name: 'Salvar conta' }));
    expect(calls().map((c) => c.url)).toEqual(['/api/registry/accounts']);
  });
  it('variable income sends the floor to the chosen account, and the choice survives the save', async () => {
    const { send, calls } = fakeSend();
    const user = userEvent.setup();
    render(<IncomeStep accounts={[ACCOUNT]} onChange={() => undefined} send={send} />);
    expect(screen.queryByRole('option', { name: 'Não tenho renda agora' })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Como você recebe'), 'variable');
    await user.type(screen.getByLabelText('Quanto você recebe no pior mês'), '1.800');
    await user.click(screen.getByRole('button', { name: 'Salvar renda' }));
    expect(calls()).toMatchObject([{ url: '/api/registry/incomes', body: { type: 'variable', account_id: 'cc', floor_text: '1.800' } }]);
    expect(screen.getByLabelText('Como você recebe')).toHaveValue('variable');
  });
  it('after "no income", the form still works once the account exists', async () => {
    const user = userEvent.setup();
    const { send } = fakeSend();
    const { rerender } = render(<IncomeStep accounts={[]} onChange={() => undefined} send={send} />);
    await user.selectOptions(screen.getByLabelText('Como você recebe'), 'none');
    rerender(<IncomeStep accounts={[ACCOUNT]} onChange={() => undefined} send={send} />);
    expect(screen.getByLabelText('Quanto cai na conta')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar renda' })).toBeInTheDocument();
  });
  it('if the income fails, keeps what was typed and still reloads the account just created', async () => {
    const { send } = fakeSend({ status: 201, body: { id: 'acc' } }, { status: 422, body: { error: { message: 'Não entendi esse valor.' } } });
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<IncomeStep accounts={[]} onChange={onChange} send={send} />);
    await user.type(screen.getByLabelText('Quanto cai na conta'), 'abc');
    await user.type(screen.getByLabelText('Em que dia do mês'), '5');
    await user.click(screen.getByRole('button', { name: 'Salvar renda' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Não entendi esse valor.');
    expect(screen.getByLabelText('Quanto cai na conta')).toHaveValue('abc');
    expect(onChange).toHaveBeenCalledOnce();
  });
  it('if the account fails, does not send the income', async () => {
    const { send, calls } = fakeSend({ status: 500, body: {} });
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<IncomeStep accounts={[]} onChange={onChange} send={send} />);
    await user.type(screen.getByLabelText('Quanto cai na conta'), '10');
    await user.type(screen.getByLabelText('Em que dia do mês'), '5');
    await user.click(screen.getByRole('button', { name: 'Salvar renda' }));
    expect(calls()).toHaveLength(1);
    expect(onChange).not.toHaveBeenCalled();
  });
});
