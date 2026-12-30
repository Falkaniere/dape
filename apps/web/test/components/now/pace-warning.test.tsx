// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { PaceWarning } from '@/components/now/pace-warning';
import { getNow } from '@/server/use-cases/get-now';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { TODAY, nowSnapshot, reais } from '../../fixtures/now-snapshot';

const highlight = getNow(nowSnapshot, TODAY).highlight as StatementHighlight;

describe('PaceWarning', () => {
  it('says how much it passes, how the month ends and that it is an estimate', () => {
    render(<PaceWarning highlight={highlight} />);
    expect(screen.getByText(/No ritmo atual/)).toHaveTextContent('No ritmo atual, a fatura passa R$ 889,75 do teto e fevereiro termina em −R$ 889,75.');
    expect(screen.getByText('Estimativa: gastos até hoje e a mediana das suas últimas 3 faturas.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver a projeção' })).toHaveAttribute('href', '/outlook');
  });
  it('with a single statement of history, does not speak of a median', () => {
    render(<PaceWarning highlight={{ ...highlight, pace: { cycles: 1, excess: reais(1), monthEnd: reais(-1) }, cardsWithoutPace: ['Nubank'] }} />);
    expect(screen.getByText(/^Estimativa/)).toHaveTextContent('Estimativa: gastos até hoje e a sua última fatura. Sem histórico, Nubank fica de fora.');
  });
  it('with statements of more than one card, speaks of all of them', () => {
    render(<PaceWarning highlight={{ ...highlight, closedStatements: [{ cardName: 'Inter', amount: reais(10), dueAt: TODAY, overdue: false, partlyPaid: false }] }} />);
    expect(screen.getByText(/as faturas passam/)).toBeInTheDocument();
  });
  it('says nothing without a pace above the ceiling', () => {
    const { container } = render(<PaceWarning highlight={{ ...highlight, pace: null }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
