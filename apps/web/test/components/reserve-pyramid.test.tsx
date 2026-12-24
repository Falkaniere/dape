// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ReservePyramid } from '@/components/reserve/reserve-pyramid';

const goals = [
  { months: 1 as const, amount: 410000 as never, reached: true },
  { months: 2 as const, amount: 820000 as never, reached: false },
  { months: 3 as const, amount: 1230000 as never, reached: false },
];

describe('ReservePyramid', () => {
  it('one layer per goal, with the core\'s amount and how many months it covers', () => {
    const { container } = render(<ReservePyramid goals={goals} saved={450000 as never} />);
    expect(container.querySelectorAll('[data-layer]')).toHaveLength(3);
    expect(screen.getByText('R$ 4.100,00')).toBeInTheDocument();
    expect(screen.getByText('R$ 12.300,00')).toBeInTheDocument();
    expect(screen.getByText('3 meses de contas')).toBeInTheDocument();
  });
  it('the 1-month layer sits at the bottom (it is the first to fill)', () => {
    const { container } = render(<ReservePyramid goals={goals} saved={450000 as never} />);
    const y = (m: string) => Number(container.querySelector(`[data-layer="${m}"]`)?.getAttribute('data-y'));
    expect(y('1')).toBeGreaterThan(y('2'));
    expect(y('2')).toBeGreaterThan(y('3'));
  });
  it('marks the layers that are already full and describes everything for screen readers', () => {
    render(<ReservePyramid goals={goals} saved={450000 as never} />);
    expect(screen.getByText('1 mês de contas · já tem')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Reserva em camadas: 1 mês de contas, R$ 4.100,00, já tem; 2 meses de contas, R$ 8.200,00; 3 meses de contas, R$ 12.300,00. Na reserva: R$ 4.500,00',
    );
  });
  it('with nothing saved, says the layers are goals still empty and how much is saved', () => {
    render(<ReservePyramid goals={goals.map((g) => ({ ...g, reached: false }))} saved={0 as never} />);
    expect(screen.getByText('Na reserva: R$ 0,00')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(/^Metas da reserva, ainda vazias: 1 mês de contas/);
  });
  it('a reserve without a reported balance is said to be unknown, never zero', () => {
    render(<ReservePyramid goals={goals.map((g) => ({ ...g, reached: false }))} saved={null} />);
    expect(screen.getByText('Na reserva: saldo não informado')).toBeInTheDocument();
    expect(screen.queryByText(/R\$\s0,00/)).toBeNull();
  });
  it('without goals it renders nothing', () => {
    const { container } = render(<ReservePyramid goals={[]} saved={0 as never} />);
    expect(container).toBeEmptyDOMElement();
  });
});
