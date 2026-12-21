// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const caminho = vi.hoisted(() => ({ atual: '/mapa' }));
vi.mock('next/navigation', () => ({ usePathname: () => caminho.atual }));
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

import { CabecalhoDoApp } from '@/componentes/cabecalho-do-app';

describe('CabecalhoDoApp', () => {
  it('mostra a marca, as 4 abas e Ajustes', () => {
    render(<CabecalhoDoApp />);
    expect(screen.getByText('dápé')).toBeInTheDocument();
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual(['Mapa', 'Conversa', 'Contas', 'Reserva', 'Ajustes']);
  });
  it('marca a aba atual com aria-current="page"', () => {
    caminho.atual = '/reserva';
    render(<CabecalhoDoApp />);
    expect(screen.getByRole('link', { name: 'Reserva' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Mapa' })).not.toHaveAttribute('aria-current');
  });
  it('Ajustes também fica marcado quando é a página atual', () => {
    caminho.atual = '/ajustes';
    render(<CabecalhoDoApp />);
    expect(screen.getByRole('link', { name: 'Ajustes' })).toHaveAttribute('aria-current', 'page');
  });
  it('a navegação de cima só aparece em telas largas', () => {
    render(<CabecalhoDoApp />);
    expect(screen.getByRole('navigation', { name: 'Principal' }).className).toMatch(/hidden .*lg:flex/);
  });
});
