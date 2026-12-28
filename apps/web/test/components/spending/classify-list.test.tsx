// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ClassifyList } from '@/components/spending/classify-list';
import { itemOf, reply, spendingView } from '../../fixtures/spending-view';

const items = [{ ...itemOf('groceries'), category: null }];

describe('ClassifyList', () => {
  it('names each transaction and saves the choice at once', async () => {
    const send = vi.fn(async () => reply(200));
    const onSaved = vi.fn();
    render(<ClassifyList items={items} options={spendingView.categoryOptions} send={send as never} onSaved={onSaved} />);
    const field = screen.getByLabelText('groceries, R$ 1.180, 4 de janeiro');
    expect(field).toHaveDisplayValue('Sem categoria');
    await userEvent.selectOptions(field, 'Mercado');
    expect(send).toHaveBeenCalledWith('/api/transactions/groceries/category', expect.objectContaining({ body: '{"category":"mercado"}' }));
    expect(onSaved).toHaveBeenCalledTimes(1);
  });
  it('says when there is nothing left', () => {
    render(<ClassifyList items={[]} options={[]} send={vi.fn() as never} onSaved={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Tudo classificado.');
  });
});
