// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { cents, project } from '@dape/core';
import { loadGolden } from './golden';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { OutputHeader } from '@/components/map/output-header';

const g1 = loadGolden('01-loan-bank-slip.json');

describe('CabecalhoSaida', () => {
  it('with an exit: "Você sai do buraco em fevereiro de 2027"', () => {
    render(<OutputHeader projection={project(g1.snapshot, g1.today, { dailySpending: cents(5000), surplusStrategy: 'avalanche' })} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Você sai do buraco em fevereiro de 2027');
    expect(screen.getByText('O que você tem menos o que você deve, no fim de cada mês.')).toBeInTheDocument();
  });
  it('growing debt: right message, link to Chat and no exit month', () => {
    render(<OutputHeader projection={{ type: 'complete', steps: [], exitMonth: null, noExitReason: 'grows_debt' }} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Com esse ritmo a dívida cresce. Vamos ver o que muda isso.');
    expect(screen.getByRole('link')).toHaveAttribute('href', '/chat');
    expect(screen.queryByText(/Você sai do buraco/)).not.toBeInTheDocument();
  });
  it('beyond the horizon: "Mais de 10 anos neste ritmo."', () => {
    render(<OutputHeader projection={{ type: 'complete', steps: [], exitMonth: null, noExitReason: 'horizonte' }} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Mais de 10 anos neste ritmo.');
  });
  it('incomplete: asks what is missing', () => {
    render(<OutputHeader projection={{ type: 'incomplete', pendingItems: [{ type: 'account_without_balance', id: 'c', description: 'Qual é o saldo de Conta Itaú?' }] }} />);
    expect(screen.getByText('Qual é o saldo de Conta Itaú?')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Completar meus dados' })).toHaveAttribute('href', '/first-run');
  });
});
