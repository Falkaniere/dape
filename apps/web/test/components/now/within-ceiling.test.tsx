// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { WithinCeiling } from '@/components/now/within-ceiling';
import { getNow } from '@/server/use-cases/get-now';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { TODAY, nowSnapshot, reais } from '../../fixtures/now-snapshot';

const highlight = getNow(nowSnapshot, TODAY).highlight as StatementHighlight;
const second = { cardId: 'nubank', cardName: 'Nubank', closesAt: TODAY, dueAt: TODAY, paidWith: null };

describe('WithinCeiling', () => {
  it('says how much fits and, right below, what the pace does', () => {
    render(<WithinCeiling highlight={highlight} />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Ainda cabem R$ 323 nesta fatura');
    expect(screen.getByText(/Se continuar assim/)).toBeInTheDocument();
    expect(screen.queryByText('Dentro do teto')).not.toBeInTheDocument();
    expect(screen.queryByText(/até fechar/)).not.toBeInTheDocument();
  });
  it('says in sight how much of the ceiling is an estimate', () => {
    render(<WithinCeiling highlight={{ ...highlight, estimatedInCeiling: { previousBalance: reais(174), otherOutflows: reais(300) } }} />);
    expect(screen.getByText('Estimativa: o teto já desconta R$ 474 de gastos fora do cartão.')).toBeInTheDocument();
  });
  it('with more than one card, speaks of the statements of the month', () => {
    render(<WithinCeiling highlight={{ ...highlight, statements: [...highlight.statements, second] }} />);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('nas faturas de fevereiro');
  });
});
