// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const path = vi.hoisted(() => ({ current: '/map' }));
vi.mock('next/navigation', () => ({ usePathname: () => path.current }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

import { AppHeader } from '@/components/app-header';

describe('AppHeader', () => {
  it('shows the brand, the 4 tabs and Settings', () => {
    render(<AppHeader />);
    expect(screen.getByText('dápé')).toBeInTheDocument();
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual(['Mapa', 'Conversa', 'Contas', 'Reserva', 'Ajustes']);
  });
  it('marks the current tab with aria-current="page"', () => {
    path.current = '/reserve';
    render(<AppHeader />);
    expect(screen.getByRole('link', { name: 'Reserva' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Mapa' })).not.toHaveAttribute('aria-current');
  });
  it('Settings is also marked when it is the current page', () => {
    path.current = '/settings';
    render(<AppHeader />);
    expect(screen.getByRole('link', { name: 'Ajustes' })).toHaveAttribute('aria-current', 'page');
  });
  it('the top navigation only shows on wide screens', () => {
    render(<AppHeader />);
    expect(screen.getByRole('navigation', { name: 'Principal' }).className).toMatch(/hidden .*lg:flex/);
  });
});
