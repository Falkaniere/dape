// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const path = vi.hoisted(() => ({ current: '/now' }));
vi.mock('next/navigation', () => ({ usePathname: () => path.current }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

import { BottomNavigation } from '@/components/bottom-navigation';

describe('BottomNavigation', () => {
  it('has the 5 tabs, in this order', () => {
    render(<BottomNavigation />);
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual(['Agora', 'Gastos', 'Conversa', 'Projeção', 'Contas']);
  });
  it('marks only the current tab with aria-current="page"', () => {
    path.current = '/accounts';
    render(<BottomNavigation />);
    expect(screen.getByRole('link', { name: 'Contas' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Agora' })).not.toHaveAttribute('aria-current');
  });
  it('sub-routes also mark the tab', () => {
    path.current = '/chat/abc';
    render(<BottomNavigation />);
    expect(screen.getByRole('link', { name: 'Conversa' })).toHaveAttribute('aria-current', 'page');
  });
  it('touch targets are at least 44px', () => {
    render(<BottomNavigation />);
    for (const l of screen.getAllByRole('link')) expect(l.className).toMatch(/min-h-11|h-11|min-h-\[44px\]/);
  });
  it('each tab has a decorative icon (outside the accessibility tree)', () => {
    render(<BottomNavigation />);
    for (const l of screen.getAllByRole('link')) expect(l.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
  it('the current tab has a mark besides the color, and only it', () => {
    path.current = '/outlook';
    render(<BottomNavigation />);
    expect(screen.getByText('Projeção').className).toMatch(/shadow-\[inset.*accent.*font-bold|font-bold.*shadow-\[inset.*accent/);
    expect(screen.getByText('Agora').className).not.toMatch(/font-bold|shadow/);
  });
  it('disappears on wide screens (there the top header does the navigation)', () => {
    render(<BottomNavigation />);
    expect(screen.getByRole('navigation').className).toMatch(/lg:hidden/);
  });
  it('tells the tour which tab is which', () => {
    const { container } = render(<BottomNavigation />);
    expect([...container.querySelectorAll('[data-tour]')].map((e) => [e.getAttribute('data-tour'), e.getAttribute('href')])).toEqual(['/spending', '/chat', '/outlook', '/accounts'].map((href) => [href.slice(1), href]));
  });
});
