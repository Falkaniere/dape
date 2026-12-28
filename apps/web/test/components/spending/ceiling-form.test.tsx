// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CeilingForm } from '@/components/spending/ceiling-form';
import { reply, spendingView } from '../../fixtures/spending-view';

function show(category: (typeof spendingView.categories)[number] | null, response = reply(200)) {
  const send = vi.fn(async () => response);
  const onSaved = vi.fn();
  render(<CeilingForm category={category} options={spendingView.categoryOptions} period="fatura" send={send as never} onSaved={onSaved} />);
  return { onSaved, sent: () => send.mock.calls.map((c) => JSON.parse((c as unknown as [string, RequestInit])[1].body as string) as unknown) };
}
const [groceries] = spendingView.categories as [(typeof spendingView.categories)[number]];

describe('CeilingForm', () => {
  it('starts from the current ceiling and changes it', async () => {
    const { sent, onSaved } = show(groceries);
    const field = screen.getByLabelText('Quanto no máximo por fatura?');
    expect(field).toHaveValue('1.100,00');
    await userEvent.clear(field);
    await userEvent.type(field, '1.200');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(sent()).toEqual([{ category: 'mercado', amount_text: '1.200' }]);
    expect(onSaved).toHaveBeenCalledTimes(1);
  });
  it('removes the ceiling only when there is one', async () => {
    const { sent } = show(groceries);
    await userEvent.click(screen.getByRole('button', { name: 'Tirar o teto' }));
    expect(sent()).toEqual([{ category: 'mercado', amount_text: null }]);
  });
  it('creates a category, with or without a ceiling, reusing the one that exists', async () => {
    const { sent } = show(null);
    expect(screen.queryByRole('button', { name: 'Tirar o teto' })).toBeNull();
    await userEvent.type(screen.getByLabelText('Nome da categoria'), 'comer fora');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await userEvent.clear(screen.getByLabelText('Nome da categoria'));
    await userEvent.type(screen.getByLabelText('Nome da categoria'), 'Pet');
    await userEvent.type(screen.getByLabelText('Teto por fatura (opcional)'), '80');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(sent()).toEqual([{ category: 'restaurantes', amount_text: null }, { category: 'Pet', amount_text: '80' }]);
  });
  it('shows why it was refused', async () => {
    const { onSaved } = show(groceries, reply(422, { error: { message: 'Não entendi esse valor.' } }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não entendi esse valor.');
    expect(onSaved).not.toHaveBeenCalled();
  });
});
