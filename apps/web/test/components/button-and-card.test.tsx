// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from '@/components/button';
import { AmountCard } from '@/components/amount-card';

describe('Botao', () => {
  it('is a real button and fires the click', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Salvar</Button>);
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(onClick).toHaveBeenCalledOnce();
  });
  it('disabled does not fire', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick} disabled>Salvar</Button>);
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
  });
  it('44px touch target', () => {
    render(<Button>Ok</Button>);
    expect(screen.getByRole('button').className).toMatch(/min-h-11/);
  });
});

describe('CartaoValor', () => {
  it('shows label and value formatted by the core', () => {
    render(<AmountCard label="Caixa" cents={123456 as never} />);
    expect(screen.getByText('Caixa')).toBeInTheDocument();
    expect(screen.getByText('R$ 1.234,56')).toBeInTheDocument();
  });
  it('negative value uses the typographic minus sign', () => {
    render(<AmountCard label="Posição" cents={-8490 as never} />);
    expect(screen.getByText('\u2212R$ 84,90')).toBeInTheDocument();
  });
});
