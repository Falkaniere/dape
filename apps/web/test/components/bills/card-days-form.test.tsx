// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CardDaysForm } from '@/components/bills/card-days-form';
import { reply } from '../../fixtures/bills-view';

const cards = [{ id: 'a', name: 'Nubank', closingDay: 25, dueDay: 5 }, { id: 'b', name: 'Inter', closingDay: 3, dueDay: 10 }];

function show(responses: Response[], list = cards) {
  const send = vi.fn(async () => responses.shift());
  const onChange = vi.fn();
  render(<CardDaysForm cards={list} onChange={onChange} send={send as never} />);
  return { onChange, sent: () => send.mock.calls.map((c) => JSON.parse((c as unknown as [string, RequestInit])[1].body as string) as unknown) };
}

describe('CardDaysForm', () => {
  it('comes with the days of the chosen card and says how many purchases moved', async () => {
    const { sent, onChange } = show([reply(200, { moved: 2, late: ['janeiro de 2027'] })]);
    expect(screen.getByLabelText('Fecha no dia')).toHaveValue(25);
    await userEvent.selectOptions(screen.getByLabelText('Cartão'), 'b');
    expect(screen.getByLabelText('Vence no dia')).toHaveValue(10);
    await userEvent.clear(screen.getByLabelText('Fecha no dia'));
    await userEvent.type(screen.getByLabelText('Fecha no dia'), '4');
    await userEvent.click(screen.getByRole('button', { name: 'Corrigir' }));
    expect(await screen.findByText(/^Dias corrigidos. 2 compras mudaram de fatura. A fatura de janeiro de 2027 já venceu e está sem pagamento anotado/)).toBeInTheDocument();
    expect(sent()).toEqual([{ card_id: 'b', closing_day: 4, due_day: 10 }]);
    expect(onChange).toHaveBeenCalledOnce();
  });
  it('says why it was refused; with one card there is nothing to choose', async () => {
    const { onChange } = show([reply(409, { error: { message: 'Já está paga.' } }), reply(200, { moved: 0 }), reply(200, { moved: 1 })], cards.slice(0, 1));
    expect(screen.queryByLabelText('Cartão')).toBeNull();
    const save = () => userEvent.click(screen.getByRole('button', { name: 'Corrigir' }));
    await save();
    expect(await screen.findByRole('alert')).toHaveTextContent('Já está paga.');
    expect(onChange).not.toHaveBeenCalled();
    await save();
    expect(await screen.findByText(/Nenhuma compra mudou/)).toBeInTheDocument();
    await save();
    expect(await screen.findByText(/1 compra mudou/)).toBeInTheDocument();
  });
  it('without a card there is nothing to correct', () => {
    show([], []);
    expect(screen.queryByRole('form')).toBeNull();
  });
});
