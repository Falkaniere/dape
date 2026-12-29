// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const path = vi.hoisted(() => ({ current: '/now' }));
vi.mock('next/navigation', () => ({ usePathname: () => path.current }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

import { AppHeader } from '@/components/app-header';

describe('AppHeader', () => {
  it('has the brand, the 5 tabs and the settings', () => {
    render(<AppHeader />);
    expect(screen.getByText('dápé')).toBeInTheDocument();
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual(['Agora', 'Gastos', 'Conversa', 'Projeção', 'Contas', 'Ajustes']);
  });
  it('marks the current tab with aria-current="page"', () => {
    path.current = '/accounts';
    render(<AppHeader />);
    expect(screen.getByRole('link', { name: 'Contas' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Agora' })).not.toHaveAttribute('aria-current');
  });
  it('Settings is also marked when it is the current page', () => {
    path.current = '/settings';
    render(<AppHeader />);
    expect(screen.getByRole('link', { name: 'Ajustes' })).toHaveAttribute('aria-current', 'page');
  });
  it('on mobile the settings are an icon with a name and a touch target of 44px', () => {
    render(<AppHeader />);
    const link = screen.getByRole('link', { name: 'Ajustes' });
    expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(link.className).toMatch(/min-h-11.*min-w-11|min-w-11.*min-h-11/);
  });
  it.each(['/chat', '/documents/x', '/money'])('on mobile %s has its own header, so this one hides', (href) => {
    path.current = href;
    const { container } = render(<AppHeader />);
    expect(container.querySelector('header')?.className).toMatch(/hidden lg:flex/);
    path.current = '/settings';
  });
  it('the top navigation only shows on wide screens', () => {
    render(<AppHeader />);
    expect(screen.getByRole('navigation', { name: 'Principal' }).className).toMatch(/hidden .*lg:flex/);
  });
});
