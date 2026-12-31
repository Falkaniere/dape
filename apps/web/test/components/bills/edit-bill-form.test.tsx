// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { cents, referenceMonth } from '@dape/core';
import { EditBillForm } from '@/components/bills/edit-bill-form';
import { reply } from '../../fixtures/bills-view';

const month = (from: string, amount: number, dueDay = 5) => ({ from: referenceMonth(from), amount: cents(amount), dueDay });
const bill = { id: 'b', name: 'Aluguel', detail: '', months: [month('2027-02', 260000), month('2027-03', 260000), month('2027-04', 300000, 8)] };

function show(response = reply(200, { id: 'b' })) {
  const send = vi.fn(async () => response);
  const onSaved = vi.fn();
  render(<EditBillForm bill={bill} onSaved={onSaved} send={send as never} />);
  return { onSaved, sent: () => send.mock.calls.map((c) => JSON.parse((c as unknown as [string, RequestInit])[1].body as string) as unknown) };
}
const type = async (label: string, text: string) => {
  await userEvent.clear(screen.getByLabelText(label));
  await userEvent.type(screen.getByLabelText(label), text);
};
const MONTH = 'Valor e dia valem a partir de';

describe('EditBillForm', () => {
  it('sends the new amount from the chosen month on', async () => {
    const { sent, onSaved } = show();
    expect(screen.getByLabelText('Valor')).toHaveValue('2.600,00');
    await type('Valor', '2800');
    await userEvent.selectOptions(screen.getByLabelText(MONTH), 'março de 2027');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(sent()).toEqual([{ idempotency_key: expect.any(String) as string, id: 'b', description: 'Aluguel', amount_text: '2800', due_day: 5, from_month: '2027-03' }]);
    expect(onSaved).toHaveBeenCalledOnce();
  });
  it('shows what is known for each month until the user types', async () => {
    show();
    await userEvent.selectOptions(screen.getByLabelText(MONTH), 'abril de 2027');
    expect(screen.getByLabelText('Valor')).toHaveValue('3.000,00');
    expect(screen.getByLabelText('Dia do vencimento')).toHaveValue(8);
  });
  it('warns that a change scheduled for later stops counting, only when something changes', async () => {
    show();
    expect(screen.queryByText(/deixa de valer/)).toBeNull();
    await type('Valor', '2800');
    expect(screen.getByText(/A mudança marcada para abril de 2027 \(R\$\s3\.000, dia 8\) deixa de valer/)).toBeInTheDocument();
  });
  it('says why it was refused', async () => {
    const { onSaved } = show(reply(409, { error: { message: 'Esse mês já foi pago.' } }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esse mês já foi pago.');
    expect(onSaved).not.toHaveBeenCalled();
  });
});
