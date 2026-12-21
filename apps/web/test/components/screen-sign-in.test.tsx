// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ScreenSignIn } from '@/components/sign-in/screen-sign-in';

describe('TelaEntrar', () => {
  it('shows the brand, the content and the privacy notice of the designed screen', () => {
    render(<ScreenSignIn><p>conteúdo do formulário</p></ScreenSignIn>);
    expect(screen.getByText('dápé')).toBeInTheDocument();
    expect(screen.getByText('conteúdo do formulário')).toBeInTheDocument();
    expect(screen.getByText('Só você vê seus números. Nem amigos nem família têm acesso à sua conta.')).toBeInTheDocument();
  });

  it('the stairs drawing is decorative (outside the accessibility tree)', () => {
    const { container } = render(<ScreenSignIn><p>x</p></ScreenSignIn>);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('is the page\'s main region', () => {
    render(<ScreenSignIn><p>x</p></ScreenSignIn>);
    expect(screen.getByRole('main')).toBeInTheDocument();
  });
});
