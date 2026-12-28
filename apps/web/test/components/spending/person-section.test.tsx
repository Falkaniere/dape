// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PersonSection } from '@/components/spending/person-section';
import { TODAY, reais, spendingView } from '../../fixtures/spending-view';

const [brother] = spendingView.people as [(typeof spendingView.people)[number]];

describe('PersonSection', () => {
  it('says whose it is and that it is not the user\'s spending', async () => {
    const onPayback = vi.fn();
    render(<PersonSection person={brother} onPayback={onPayback} onUndoPayment={vi.fn()} />);
    expect(screen.getByRole('heading')).toHaveTextContent('De Irmão: R$ 240');
    expect(screen.getByText(/não é gasto seu\. Fica fora das categorias/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Anotar quando pagar' }));
    expect(onPayback).toHaveBeenCalledTimes(1);
  });
  it('shows what was paid back, which can be undone, and stops asking when nothing is left', async () => {
    const onUndoPayment = vi.fn();
    render(<PersonSection person={{ ...brother, debts: [], payments: [{ id: 'p', date: TODAY, amount: reais(240) }] }} onPayback={vi.fn()} onUndoPayment={onUndoPayment} />);
    expect(screen.getByText(/Pagou R\$ 240 em 13 de janeiro/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Anotar quando pagar' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Desfazer pagamento de R$ 240' }));
    expect(onUndoPayment).toHaveBeenCalledWith('p');
  });
});
