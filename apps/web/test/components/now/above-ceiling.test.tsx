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
    expect(screen.getByText('Fevereiro termina em')).toBeInTheDocument();
    expect(screen.getByText('Se não gastar mais').parentElement).toHaveTextContent('−R$ 407');
    expect(screen.getByText('Se continuar assim').parentElement).toHaveTextContent('−R$ 1.619,75');
    expect(screen.getByText(/O ritmo é uma estimativa/)).toHaveTextContent('O ritmo é uma estimativa: cerca de R$ 110,25 por dia até segunda, 25.');
    expect(screen.getByRole('link', { name: 'Ver o que está pesando' })).toHaveAttribute('href', '/spending');
    expect(screen.getByRole('link', { name: 'Perguntar como cobrir os R$ 407' })).toHaveAttribute('href', '/chat?ask=cover');
  });
  it('without history says only how the month ends if nothing else is bought', () => {
    render(<AboveCeiling highlight={{ ...highlight, pace: null }} />);
    expect(screen.getByText('Se não gastar mais')).toBeInTheDocument();
    expect(screen.queryByText('Se continuar assim')).not.toBeInTheDocument();
  });
  it('says in sight how much of the ceiling is an estimate', () => {
    render(<AboveCeiling highlight={{ ...highlight, estimatedInCeiling: { previousBalance: reais(174), otherOutflows: reais(300) } }} />);
    expect(screen.getByText('Estimativa: o teto já desconta R$ 474 de gastos fora do cartão.')).toBeInTheDocument();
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
