// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TelaEntrar } from '@/componentes/entrar/tela-entrar';

describe('TelaEntrar', () => {
  it('mostra a marca, o conteúdo e o aviso de privacidade da tela desenhada', () => {
    render(<TelaEntrar><p>conteúdo do formulário</p></TelaEntrar>);
    expect(screen.getByText('dápé')).toBeInTheDocument();
    expect(screen.getByText('conteúdo do formulário')).toBeInTheDocument();
    expect(screen.getByText('Só você vê seus números. Nem amigos nem família têm acesso à sua conta.')).toBeInTheDocument();
  });

  it('o desenho da escada é decorativo (fora da árvore de acessibilidade)', () => {
    const { container } = render(<TelaEntrar><p>x</p></TelaEntrar>);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('é a região principal da página', () => {
    render(<TelaEntrar><p>x</p></TelaEntrar>);
    expect(screen.getByRole('main')).toBeInTheDocument();
  });
});
