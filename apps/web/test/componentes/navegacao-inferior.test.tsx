// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const caminho = vi.hoisted(() => ({ atual: '/mapa' }));
vi.mock('next/navigation', () => ({ usePathname: () => caminho.atual }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

import { NavegacaoInferior } from '@/componentes/navegacao-inferior';

describe('NavegacaoInferior', () => {
  it('tem as 4 abas, nesta ordem', () => {
    render(<NavegacaoInferior />);
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual(['Mapa', 'Conversa', 'Contas', 'Reserva']);
  });
  it('marca só a aba atual com aria-current="page"', () => {
    caminho.atual = '/contas';
    render(<NavegacaoInferior />);
    expect(screen.getByRole('link', { name: 'Contas' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Mapa' })).not.toHaveAttribute('aria-current');
  });
  it('subrotas também marcam a aba', () => {
    caminho.atual = '/conversa/abc';
    render(<NavegacaoInferior />);
    expect(screen.getByRole('link', { name: 'Conversa' })).toHaveAttribute('aria-current', 'page');
  });
  it('alvos de toque têm pelo menos 44px', () => {
    render(<NavegacaoInferior />);
    for (const l of screen.getAllByRole('link')) expect(l.className).toMatch(/min-h-11|h-11|min-h-\[44px\]/);
  });
  it('cada aba tem um ícone decorativo (fora da árvore de acessibilidade)', () => {
    render(<NavegacaoInferior />);
    for (const l of screen.getAllByRole('link')) expect(l.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
  it('some em telas largas (lá o cabeçalho de cima faz a navegação)', () => {
    render(<NavegacaoInferior />);
    expect(screen.getByRole('navigation').className).toMatch(/lg:hidden/);
  });
});
