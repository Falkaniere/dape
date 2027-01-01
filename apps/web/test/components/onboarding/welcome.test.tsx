// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { Welcome } from '@/components/onboarding/welcome';

describe('onboarding screen', () => {
  it('uses the texts of the designed screen', () => {
    render(<Welcome />);
    expect(screen.getByRole('heading', { name: 'Saia do buraco um mês de cada vez' })).toBeInTheDocument();
    expect(screen.getByText('Conte o que entra, o que sai e o que você deve. O app desenha o caminho de volta.')).toBeInTheDocument();
  });
  it('"Começar" leva a /entrar', () => {
    render(<Welcome />);
    expect(screen.getByRole('link', { name: 'Começar' })).toHaveAttribute('href', '/sign-in');
  });
  it('"Já tenho conta" opens the sign-in screen for a returning person', () => {
    render(<Welcome />);
    expect(screen.getByRole('link', { name: 'Já tenho conta' })).toHaveAttribute('href', '/sign-in?mode=returning');
  });
  it('the stairs illustration is described for screen readers', () => {
    render(<Welcome />);
    expect(screen.getByRole('img', { name: 'Um buraco com uma escada que sobe até passar do nível do chão' })).toBeInTheDocument();
  });
  it('shows the dápé brand', () => {
    render(<Welcome />);
    expect(screen.getByText('dápé')).toBeInTheDocument();
  });
});
