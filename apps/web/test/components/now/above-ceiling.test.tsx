// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { cents } from '@dape/core';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { AboveCeiling } from '@/components/now/above-ceiling';
import { getNow } from '@/server/use-cases/get-now';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { TODAY, aboveCeilingSnapshot, reais } from '../../fixtures/now-snapshot';

const highlight = getNow(aboveCeilingSnapshot, TODAY).highlight as StatementHighlight;

describe('AboveCeiling', () => {
  it('says what passed, how the month ends and until when each purchase makes it worse', () => {
    render(<AboveCeiling highlight={highlight} />);
    expect(screen.getByText('Acima do teto')).toBeInTheDocument();
    expect(screen.getByText('A fatura está em R$ 4.610. O teto é R$ 4.203.')).toBeInTheDocument();
    expect(screen.getByText('Até o teto, R$ 4.203')).toBeInTheDocument();
    expect(screen.getByText('R$ 407 além do teto')).toBeInTheDocument();
    expect(screen.getByText(/Se a fatura fechar assim, fevereiro termina em/)).toHaveTextContent(
      'Se a fatura fechar assim, fevereiro termina em −R$ 407. Cada real gasto no cartão antes de segunda, 25, aumenta essa falta.');
    expect(screen.getByRole('link', { name: 'Ver o que está pesando' })).toHaveAttribute('href', '/spending');
    expect(screen.getByRole('link', { name: 'Planejar fevereiro na conversa' })).toHaveAttribute('href', '/chat');
  });
  it('says in sight how much of the ceiling is an estimate, and opens the sum that gives it', () => {
    render(<AboveCeiling highlight={{ ...highlight, estimatedInCeiling: { previousBalance: reais(174), otherOutflows: reais(300) } }} />);
    expect(screen.getByText('Estimativa: o teto já desconta R$ 474 de gastos fora do cartão.')).toBeInTheDocument();
    expect(screen.getByText('Entra em fevereiro')).toBeInTheDocument();
  });
  it('with statements of more than one card, speaks of all of them', () => {
    render(<AboveCeiling highlight={{ ...highlight, closedStatements: [{ cardName: 'Inter', amount: reais(10), dueAt: TODAY, overdue: false, partlyPaid: false }] }} />);
    expect(screen.getByText(/Se as faturas fecharem assim/)).toBeInTheDocument();
  });
  it('with a ceiling below zero, says that the month already lacks money without the statement', () => {
    render(<AboveCeiling highlight={{ ...highlight, ceiling: reais(-100), current: reais(300), left: reais(-400) }} />);
    expect(screen.getByText('A fatura está em R$ 300. Mesmo sem ela, fevereiro já terminaria em −R$ 100.')).toBeInTheDocument();
    expect(screen.queryByText(/Até o teto/)).not.toBeInTheDocument();
  });
  it('with nothing on the statement there is no bar to draw', () => {
    render(<AboveCeiling highlight={{ ...highlight, ceiling: reais(-100), current: cents(0), left: reais(-100) }} />);
    expect(screen.queryByText(/além do teto/)).not.toBeInTheDocument();
  });
});
