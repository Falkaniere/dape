// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PiramideReserva } from '@/componentes/reserva/piramide-reserva';

const metas = [
  { meses: 1 as const, valor: 410000 as never, atingida: true },
  { meses: 2 as const, valor: 820000 as never, atingida: false },
  { meses: 3 as const, valor: 1230000 as never, atingida: false },
];

describe('PiramideReserva', () => {
  it('uma camada por meta, com o valor do core e quantos meses cobre', () => {
    const { container } = render(<PiramideReserva metas={metas} />);
    expect(container.querySelectorAll('[data-camada]')).toHaveLength(3);
    expect(screen.getByText('R$ 4.100,00')).toBeInTheDocument();
    expect(screen.getByText('R$ 12.300,00')).toBeInTheDocument();
    expect(screen.getByText('3 meses de contas')).toBeInTheDocument();
  });
  it('a camada de 1 mês fica embaixo (é a primeira a encher)', () => {
    const { container } = render(<PiramideReserva metas={metas} />);
    const y = (m: string) => Number(container.querySelector(`[data-camada="${m}"]`)?.getAttribute('data-y'));
    expect(y('1')).toBeGreaterThan(y('2'));
    expect(y('2')).toBeGreaterThan(y('3'));
  });
  it('marca as camadas que já estão cheias e descreve tudo para leitores de tela', () => {
    render(<PiramideReserva metas={metas} />);
    expect(screen.getByText('1 mês de contas · já tem')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Reserva em camadas: 1 mês de contas, R$ 4.100,00, já tem; 2 meses de contas, R$ 8.200,00; 3 meses de contas, R$ 12.300,00',
    );
  });
  it('sem metas não renderiza', () => {
    const { container } = render(<PiramideReserva metas={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
