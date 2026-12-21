// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { cents, project } from '@dape/core';
import { loadGolden } from './golden';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { ExitHeader } from '@/components/map/exit-header';

const g1 = loadGolden('01-loan-slip.json');

describe('ExitHeader', () => {
  it('with an exit: "Você sai do buraco em fevereiro de 2027"', () => {
    render(<ExitHeader projection={project(g1.snapshot, g1.today, { spendingDaily: cents(5000), strategySurplus: 'avalanche' })} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Você sai do buraco em fevereiro de 2027');
    expect(screen.getByText('O que você tem menos o que você deve, no fim de cada mês.')).toBeInTheDocument();
  });
  it('a growing debt: the right message, link to Chat and no exit month', () => {
    render(<ExitHeader projection={{ type: 'complete', steps: [], exitMonth: null, noExitReason: 'debt_grows' }} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Com esse ritmo a dívida cresce. Vamos ver o que muda isso.');
    expect(screen.getByRole('link')).toHaveAttribute('href', '/chat');
    expect(screen.queryByText(/Você sai do buraco/)).not.toBeInTheDocument();
  });
  it('beyond the horizon: "Mais de 10 anos neste ritmo."', () => {
    render(<ExitHeader projection={{ type: 'complete', steps: [], exitMonth: null, noExitReason: 'horizon' }} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Mais de 10 anos neste ritmo.');
  });
  it('incomplete: asks what is missing', () => {
    render(<ExitHeader projection={{ type: 'incomplete', pendings: [{ type: 'account_without_balance', id: 'c', description: 'Qual é o saldo de Conta Itaú?' }] }} />);
    expect(screen.getByText('Qual é o saldo de Conta Itaú?')).toBeInTheDocument();
  });
});
