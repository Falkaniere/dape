// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { cents, project } from '@dape/core';
import type { Step } from '@dape/core';
import { loadGolden } from './golden';
import { vi } from 'vitest';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { MonthAlerts } from '@/components/map/month-alerts';
import { MonthsTable } from '@/components/map/months-table';

const g1 = loadGolden('01-loan-bank-slip.json');
const proj = project(g1.snapshot, g1.today, { dailySpending: cents(5000), surplusStrategy: 'avalanche', horizonMonths: 6 });
const steps: Step[] = proj.type === 'complete' ? proj.steps : [];

describe('AlertasMes', () => {
  it('the negative_cash alert appears in the right month', () => {
    const checked = steps.map((d) => (d.referenceMonth === '2027-03' ? { ...d, alerts: ['negative_cash' as const] } : d));
    render(<MonthAlerts steps={checked} />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Em março de 2027 o caixa fica negativo');
    expect(alert).toHaveAttribute('data-alert', 'negative_cash');
  });
  it('the same alert in many months is one sentence, with the months folded away', () => {
    const checked = steps.map((d) => ({ ...d, alerts: ['negative_cash' as const] }));
    const { container } = render(<MonthAlerts steps={checked} />);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent('De janeiro a junho de 2027 o caixa fica negativo, mesmo que a sua posição melhore. São os meses que não fecham.');
    const details = container.querySelector('details') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details).toHaveTextContent('Ver os 6 meses');
    expect(details.querySelectorAll('li')).toHaveLength(6);
  });
  it('oferece "Ver como resolver" na Conversa', () => {
    const checked = steps.map((d) => (d.referenceMonth === '2027-03' ? { ...d, alerts: ['negative_cash' as const] } : d));
    render(<MonthAlerts steps={checked} />);
    expect(screen.getByRole('link', { name: 'Ver como resolver' })).toHaveAttribute('href', '/chat');
  });
  it('sem alertas, nada aparece', () => {
    const { container } = render(<MonthAlerts steps={steps} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('MonthsTable', () => {
  const [first] = steps as [Step];
  const zeroed: Step = { ...first, inflows: cents(0), bills: cents(0), paidStatements: cents(0), otherOutflows: cents(0), totalDailySpending: cents(0), settledInflows: cents(0), settledOutflows: cents(0) };
  const cells = () => screen.getAllByRole('cell').map((x) => x.textContent);

  it('says what comes in, what goes out and what is left', () => {
    render(<MonthsTable steps={steps} />);
    expect(screen.getAllByRole('columnheader').map((x) => x.textContent)).toEqual(['Mês', 'Entra', 'Sai', 'Sobra']);
  });
  it('shows the next 6 months, even when the projection goes further', () => {
    const long = project(g1.snapshot, g1.today, { dailySpending: cents(5000), surplusStrategy: 'avalanche', horizonMonths: 12 });
    render(<MonthsTable steps={long.type === 'complete' ? long.steps : []} />);
    expect(screen.getAllByRole('rowheader')).toHaveLength(6);
    expect(screen.getByRole('row', { name: /junho de 2027/ })).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /julho de 2027/ })).not.toBeInTheDocument();
  });
  it('shows the whole month, with the daily spending in what goes out', () => {
    render(<MonthsTable steps={[{ ...zeroed, inflows: cents(100), settledInflows: cents(850000), bills: cents(20000), settledOutflows: cents(397000), totalDailySpending: cents(150000) }]} />);
    expect(cells()).toEqual(['R$ 8.501,00', 'R$ 5.670,00', 'R$ 2.831,00']);
  });
  it('marks a month that does not close', () => {
    render(<MonthsTable steps={[{ ...zeroed, inflows: cents(100000), bills: cents(150000) }]} />);
    const [, , leftover] = screen.getAllByRole('cell');
    expect(leftover).toHaveTextContent('−R$ 500,00');
    expect(leftover).toHaveAttribute('data-short');
  });
  it('explains what is left and how the current month counts', () => {
    render(<MonthsTable steps={steps} />);
    expect(screen.getByText(/A sobra vai para as dívidas ou fica guardada/)).toHaveTextContent('Neste mês, o gasto por dia conta só de hoje em diante.');
  });
});
