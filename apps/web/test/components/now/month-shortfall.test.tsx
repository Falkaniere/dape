// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { MonthShortfall } from '@/components/now/month-shortfall';
import { getNow } from '@/server/use-cases/get-now';
import type { StatementHighlight } from '@/server/use-cases/get-now';
import { TODAY, nowSnapshot, reais, shortMonthSnapshot } from '../../fixtures/now-snapshot';

const highlightOf = (s: typeof nowSnapshot) => getNow(s, TODAY).highlight as StatementHighlight;

describe('MonthShortfall', () => {
  it('names the month, the amount and why the statement still has room', () => {
    render(<MonthShortfall highlight={highlightOf(shortMonthSnapshot)} />);
    expect(screen.getByText('Vai faltar dinheiro em janeiro')).toBeInTheDocument();
    expect(screen.getByText(/O mês termina em/)).toHaveTextContent('O mês termina em −R$ 85. O teto acima é da fatura que vence em fevereiro.');
    expect(screen.queryByText(/^Estimativa/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver a projeção' })).toHaveAttribute('href', '/outlook');
  });
  it('says when part of it is an estimate', () => {
    const h = highlightOf(shortMonthSnapshot);
    render(<MonthShortfall highlight={{ ...h, monthShortfall: { ...h.monthShortfall!, estimate: reais(50) } }} />);
    expect(screen.getByText(/^Estimativa: já desconta R\$ 50/)).toBeInTheDocument();
  });
  it('is silent when every month until the statement ends well', () => {
    const { container } = render(<MonthShortfall highlight={highlightOf(nowSnapshot)} />);
    expect(container).toBeEmptyDOMElement();
  });
});
