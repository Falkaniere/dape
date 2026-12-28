// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TransactionRow } from '@/components/spending/transaction-row';
import { itemOf, reply, spendingView } from '../../fixtures/spending-view';

function show(id: string, response = reply(200), over: Partial<ReturnType<typeof itemOf>> = {}) {
  const send = vi.fn(async () => response);
  const on = { onCorrect: vi.fn(), onChanged: vi.fn(), onUndone: vi.fn() };
  render(<ul><TransactionRow item={{ ...itemOf(id), ...over }} options={spendingView.categoryOptions} send={send as never} {...on} /></ul>);
  return { send, ...on };
}
const open = () => userEvent.click(screen.getByRole('button', { expanded: false }));

describe('TransactionRow', () => {
  it('shows only the transaction until it is tapped', async () => {
    const { onCorrect } = show('groceries');
    expect(screen.getByRole('button')).toHaveAccessibleName('groceries Mercado R$ 1.180,00');
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Corrigir' }));
    expect(onCorrect).toHaveBeenCalledTimes(1);
  });
  it('changes the category at once', async () => {
    const { send, onChanged } = show('groceries');
    await open();
    await userEvent.selectOptions(screen.getByLabelText('Categoria'), 'Lazer');
    expect(send).toHaveBeenCalledWith('/api/transactions/groceries/category', expect.objectContaining({ body: '{"category":"lazer"}' }));
    expect(onChanged).toHaveBeenCalledTimes(1);
  });
  it('undoing asks first', async () => {
    const { send, onUndone } = show('groceries');
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(send).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Manter' }));
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sim, desfazer' }));
    expect(send).toHaveBeenCalledWith('/api/transactions/groceries/undo', { method: 'POST' });
    expect(onUndone).toHaveBeenCalledTimes(1);
  });
  it('of an installment, warns that the whole purchase goes, and there is no correction nor category', async () => {
    show('Geladeira');
    await open();
    expect(screen.queryByRole('button', { name: 'Corrigir' })).toBeNull();
    expect(screen.queryByLabelText('Categoria')).toBeNull();
    expect(screen.getByText(/desfaça e lance de novo/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(screen.getByText(/As 10 parcelas saem de todas as faturas/)).toBeInTheDocument();
  });
  it("someone else's purchase has no category to choose", async () => {
    show('brother');
    await open();
    expect(screen.queryByLabelText('Categoria')).toBeNull();
    expect(screen.getByRole('button', { name: 'Corrigir' })).toBeInTheDocument();
  });
  it.each([['payback', /desfaça primeiro o pagamento, em “De Irmão”/], ['refund', /desfaça primeiro o estorno/]] as const)('with a %s on it, says what to undo first and does not offer to undo', async (tied, text) => {
    show('brother', reply(200), { tied, correction: null });
    await open();
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
  });
  it('shows why it was refused', async () => {
    const { onUndone } = show('groceries', reply(404, { error: { message: 'Não encontrei isso.' } }));
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sim, desfazer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não encontrei isso.');
    expect(onUndone).not.toHaveBeenCalled();
  });
});
