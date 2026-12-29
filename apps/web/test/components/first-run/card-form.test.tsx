// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CardForm } from '@/components/first-run/card-form';
import { fakeSend } from './support';

const account = (id: string, inCash = true) => ({ id, name: `Conta ${id}`, balance: null, inCash });
const fill = async () => {
  await userEvent.type(screen.getByLabelText('Fecha no dia'), '25');
  await userEvent.type(screen.getByLabelText('Vence no dia'), '5');
};

describe('CardForm', () => {
  it('without a name, saves the suggested one, paid by the only everyday account', async () => {
    const { send, calls } = fakeSend();
    const onSaved = vi.fn();
    render(<CardForm accounts={[account('r', false), account('a')]} action="Continuar" onSaved={onSaved} send={send} />);
    expect(screen.queryByLabelText('Paga pela conta')).not.toBeInTheDocument();
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(calls()).toMatchObject([{ url: '/api/registry/cards', body: { name: 'Cartão principal', closing_day: 25, due_day: 5, payment_account_id: 'a' } }]);
    expect(onSaved).toHaveBeenCalledOnce();
  });
  it('with more than one everyday account, asks which one pays', async () => {
    const { send, calls } = fakeSend();
    render(<CardForm accounts={[account('a'), account('b')]} action="Continuar" onSaved={() => undefined} send={send} />);
    await userEvent.type(screen.getByLabelText('Nome do cartão'), 'Nubank');
    await fill();
    await userEvent.selectOptions(screen.getByLabelText('Paga pela conta'), 'b');
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(calls()[0]?.body).toMatchObject({ name: 'Nubank', payment_account_id: 'b' });
  });
  it('without a suggestion, the name is required, so two cards never share one', async () => {
    const { send } = fakeSend();
    render(<CardForm accounts={[account('a')]} suggestName={false} action="Salvar cartão" onSaved={() => undefined} send={send} />);
    expect(screen.getByLabelText('Nome do cartão')).toBeRequired();
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Salvar cartão' }));
    expect(send).not.toHaveBeenCalled();
  });
  it('shows why it was not saved and stays', async () => {
    const { send } = fakeSend({ status: 422, body: { error: { message: 'O dia vai de 1 a 31.' } } });
    const onSaved = vi.fn();
    render(<CardForm accounts={[account('a')]} action="Continuar" onSaved={onSaved} send={send} />);
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('O dia vai de 1 a 31.');
    expect(onSaved).not.toHaveBeenCalled();
  });
});
