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

describe('TabelaMeses', () => {
  it('shows cash and position for each month, formatted by the core', () => {
    render(<MonthsTable steps={steps} />);
    expect(screen.getByRole('row', { name: /janeiro de 2027/ })).toHaveTextContent('R$ 1.390,00');
    expect(screen.getByRole('row', { name: /janeiro de 2027/ })).toHaveTextContent('−R$ 1.090,00');
    expect(screen.getByRole('row', { name: /fevereiro de 2027/ })).toHaveTextContent('R$ 260,00');
  });
  it('shows the whole month: what the balance already had plus what is still to come', () => {
    const [first] = steps as [Step];
    render(<MonthsTable steps={[{ ...first, inflows: cents(100), settledInflows: cents(850000), bills: cents(20000), paidStatements: cents(0), otherOutflows: cents(0), settledOutflows: cents(397000) }]} />);
    const cells = screen.getAllByRole('cell').map((x) => x.textContent);
    expect(cells.slice(0, 2)).toEqual(['R$ 8.501,00', 'R$ 4.170,00']);
  });
});
