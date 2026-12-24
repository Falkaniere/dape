// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import Page from '@/app/onboarding/page';

describe('onboarding screen', () => {
  it('uses the texts of the designed screen', () => {
    render(<Page />);
    expect(screen.getByRole('heading', { name: 'Saia do buraco um mês de cada vez' })).toBeInTheDocument();
    expect(screen.getByText('Conte o que entra, o que sai e o que você deve. O app desenha o caminho de volta.')).toBeInTheDocument();
  });
  it('"Montar meu mapa" leva a /entrar', () => {
    render(<Page />);
    expect(screen.getByRole('link', { name: 'Montar meu mapa' })).toHaveAttribute('href', '/sign-in');
  });
  it('"Já tenho conta" opens the sign-in screen for a returning person', () => {
    render(<Page />);
    expect(screen.getByRole('link', { name: 'Já tenho conta' })).toHaveAttribute('href', '/sign-in?mode=returning');
  });
  it('the stairs illustration is described for screen readers', () => {
    render(<Page />);
    expect(screen.getByRole('img', { name: 'Um buraco com uma escada que sobe até passar do nível do chão' })).toBeInTheDocument();
  });
  it('shows the dápé brand', () => {
    render(<Page />);
    expect(screen.getByText('dápé')).toBeInTheDocument();
  });
});
