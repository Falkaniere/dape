// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import Page from '@/app/comeco/page';

describe('tela Começo', () => {
  it('usa os textos da tela desenhada', () => {
    render(<Page />);
    expect(screen.getByRole('heading', { name: 'Saia do buraco um mês de cada vez' })).toBeInTheDocument();
    expect(screen.getByText('Conte o que entra, o que sai e o que você deve. O app desenha o caminho de volta.')).toBeInTheDocument();
  });
  it('"Montar meu mapa" leva a /entrar', () => {
    render(<Page />);
    expect(screen.getByRole('link', { name: 'Montar meu mapa' })).toHaveAttribute('href', '/entrar');
  });
  it('a ilustração da escada é descrita para leitores de tela', () => {
    render(<Page />);
    expect(screen.getByRole('img', { name: 'Um buraco com uma escada que sobe até passar do nível do chão' })).toBeInTheDocument();
  });
  it('mostra a marca dápé', () => {
    render(<Page />);
    expect(screen.getByText('dápé')).toBeInTheDocument();
  });
});
