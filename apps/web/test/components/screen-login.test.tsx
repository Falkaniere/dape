// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ScreenLogin } from '@/components/login/screen-login';

describe('ScreenLogin', () => {
  it('shows the brand, the content and the privacy notice of the designed screen', () => {
    render(<ScreenLogin><p>conteúdo do formulário</p></ScreenLogin>);
    expect(screen.getByText('dápé')).toBeInTheDocument();
    expect(screen.getByText('conteúdo do formulário')).toBeInTheDocument();
    expect(screen.getByText('Só você vê seus números. Nem amigos nem família têm acesso à sua conta.')).toBeInTheDocument();
  });

  it('the staircase drawing is decorative (outside the accessibility tree)', () => {
    const { container } = render(<ScreenLogin><p>x</p></ScreenLogin>);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('is the page\'s main region', () => {
    render(<ScreenLogin><p>x</p></ScreenLogin>);
    expect(screen.getByRole('main')).toBeInTheDocument();
  });
});
