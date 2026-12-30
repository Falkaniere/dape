// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import { cents } from '@dape/core';
import { ReserveCard } from '@/components/money-screen/reserve-card';
import { moneyView } from '../../fixtures/money-view';

const { reserve } = moneyView();
const [account] = reserve.accounts;

describe('ReserveCard', () => {
  it('says how much there is of the goal, in words and in the bar', () => {
    render(<ReserveCard reserve={reserve} />);
    const card = screen.getByRole('region', { name: 'Reserva' });
    expect(card).toHaveTextContent('R$ 3.000 de R$ 5.100');
    expect(card).toHaveTextContent('A meta é um mês de contas fixas. A reserva não entra na projeção: o app conta como se ela não existisse.');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(card.querySelector('[data-fill]')).toHaveStyle({ width: `${(3000 / 5100) * 100}%` });
  });

  it('offers to use or to keep money when that can be done', async () => {
    const onMove = vi.fn();
    render(<ReserveCard reserve={reserve} onMove={onMove} />);
    await userEvent.click(screen.getByRole('button', { name: 'Usar ou guardar dinheiro' }));
    expect(onMove).toHaveBeenCalled();
  });

  it('past the goal, the bar is full and no more', () => {
    const { container } = render(<ReserveCard reserve={{ ...reserve, saved: cents(900000) }} />);
    expect(container.querySelector('[data-fill]')).toHaveStyle({ width: '100%' });
  });

  it('without a known balance it is said to be unknown, never zero', () => {
    const { container } = render(<ReserveCard reserve={{ ...reserve, saved: null, accounts: [{ ...account!, balance: null }] }} />);
    expect(container).toHaveTextContent('Falta informar o saldo da reserva. A meta é R$ 5.100.');
    expect(container.querySelector('[data-fill]')).toBeNull();
  });

  it('without a reserve or without bills it says what is missing', () => {
    const { container, rerender } = render(<ReserveCard reserve={{ accounts: [], saved: null, goal: cents(510000) }} />);
    expect(container).toHaveTextContent('Você ainda não tem uma reserva aqui. Para acompanhar, adicione uma conta do tipo Reserva. A meta é R$ 5.100.');
    rerender(<ReserveCard reserve={{ ...reserve, goal: null }} />);
    expect(container).toHaveTextContent('R$ 3.000');
    expect(container).toHaveTextContent('A meta aparece quando você cadastrar suas contas fixas.');
    expect(container.querySelector('[data-fill]')).toBeNull();
  });

  it('with more than one reserve account, each one is listed', () => {
    render(<ReserveCard reserve={{ ...reserve, accounts: [account!, { ...account!, id: 'r2', name: 'Caixinha', balance: null }] }} />);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Reserva R$ 3.000', 'Caixinha Sem saldo informado']);
  });
});
