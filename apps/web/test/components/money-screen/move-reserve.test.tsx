// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MoveReserve } from '@/components/money-screen/move-reserve';
import { moneyView } from '../../fixtures/money-view';

const money = moneyView();
const show = (send = vi.fn<typeof fetch>(async () => Response.json({ id: 'x' }, { status: 201 }))) => {
  const onDone = vi.fn();
  const onCancel = vi.fn();
  render(<MoveReserve reserves={money.reserve.accounts} accounts={money.accounts} onDone={onDone} onCancel={onCancel} send={send} />);
  return { send, onDone, onCancel };
};
const row = (name: string) => screen.getByRole('row', { name: new RegExp(name) });

describe('MoveReserve', () => {
  it('shows where both end up before anything is saved, and saves on confirm', async () => {
    const { send, onDone } = show();
    expect(screen.getByRole('button', { name: 'Confirmar' })).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Valor, em reais'), '400');
    expect(row('Reserva fica com')).toHaveTextContent('R$ 2.600');
    expect(row('Conta fica com')).toHaveTextContent('R$ 1.645');
    expect(send).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(send.mock.calls[0]?.[0]).toBe('/api/reserve/move');
    expect(JSON.parse(send.mock.calls[0]?.[1]?.body as string)).toMatchObject({ direction: 'use', amount_text: '400' });
    expect(onDone).toHaveBeenCalled();
  });
  it('says that what is recorded today is already inside these balances', () => {
    show();
    expect(screen.getByText('Estes passam a ser os saldos de hoje. O que você anotar hoje não muda nenhum dos dois.')).toBeInTheDocument();
  });
  it('putting money in goes the other way', async () => {
    show();
    await userEvent.click(screen.getByRole('button', { name: 'Guardar nela' }));
    await userEvent.type(screen.getByLabelText('Valor, em reais'), '245');
    expect(row('Reserva fica com')).toHaveTextContent('R$ 3.245');
    expect(row('Conta fica com')).toHaveTextContent('R$ 1.000');
  });
  it('never takes more than there is', async () => {
    show();
    await userEvent.type(screen.getByLabelText('Valor, em reais'), '3001');
    expect(screen.getByRole('alert')).toHaveTextContent('A reserva tem R$ 3.000.');
    expect(screen.getByRole('button', { name: 'Confirmar' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Guardar nela' }));
    expect(screen.getByRole('alert')).toHaveTextContent('A conta tem R$ 1.245.');
  });
  it('says what the server refused, and can be cancelled', async () => {
    const { onDone, onCancel } = show(vi.fn<typeof fetch>(async () => Response.json({ error: { message: 'A reserva tem R$ 100.' } }, { status: 409 })));
    await userEvent.type(screen.getByLabelText('Valor, em reais'), '400');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('A reserva tem R$ 100.');
    expect(onDone).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalled();
  });
});
