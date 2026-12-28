// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PaidList } from '@/components/bills/paid-list';
import { billsView } from '../../fixtures/bills-view';

describe('PaidList', () => {
  it('is folded, and each payment can be undone', async () => {
    const onUndo = vi.fn();
    render(<PaidList month={billsView.current} disabled={false} onUndo={onUndo} />);
    expect(screen.getByRole('group')).not.toHaveAttribute('open');
    await userEvent.click(screen.getByText('Pagas em janeiro: 4, R$ 10.207'));
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer pagamento de Aluguel' }));
    expect(onUndo).toHaveBeenCalledWith('paid-Aluguel', 'Aluguel');
    expect(screen.getByRole('button', { name: 'Desfazer pagamento de Fatura Cartão principal' })).toBeInTheDocument();
  });
  it('is not there when nothing was paid', () => {
    const { container } = render(<PaidList month={{ ...billsView.current, paid: [] }} disabled={false} onUndo={() => undefined} />);
    expect(container).toBeEmptyDOMElement();
  });
});
