// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from '@/components/button';
import { CardValue } from '@/components/card-value';

describe('Botao', () => {
  it('is a real button and fires the click', async () => {
    const toClick = vi.fn();
    render(<Button onClick={toClick}>Salvar</Button>);
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(toClick).toHaveBeenCalledOnce();
  });
  it('disabled does not fire', async () => {
    const toClick = vi.fn();
    render(<Button onClick={toClick} disabled>Salvar</Button>);
    await userEvent.click(screen.getByRole('button'));
    expect(toClick).not.toHaveBeenCalled();
  });
  it('44px touch target', () => {
    render(<Button>Ok</Button>);
    expect(screen.getByRole('button').className).toMatch(/min-h-11/);
  });
});

describe('CardValue', () => {
  it('shows label and value formatted by the core', () => {
    render(<CardValue label="Caixa" cents={123456 as never} />);
    expect(screen.getByText('Caixa')).toBeInTheDocument();
    expect(screen.getByText('R$ 1.234,56')).toBeInTheDocument();
  });
  it('a negative value uses the typographic minus sign', () => {
    render(<CardValue label="Posição" cents={-8490 as never} />);
    expect(screen.getByText('\u2212R$ 84,90')).toBeInTheDocument();
  });
});
