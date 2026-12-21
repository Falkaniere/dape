// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { cents, project } from '@dape/core';
import type { Step } from '@dape/core';
import { loadGolden } from './golden';
import { vi } from 'vitest';
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
import { AlertsMonth } from '@/components/map/alerts-month';
import { TableMonths } from '@/components/map/table-months';

const g1 = loadGolden('01-loan-slip.json');
const proj = project(g1.snapshot, g1.today, { spendingDaily: cents(5000), strategySurplus: 'avalanche', horizonMonths: 6 });
const steps: Step[] = proj.type === 'complete' ? proj.steps : [];

describe('AlertsMonth', () => {
  it('the cash_negative alert shows up in the right month', () => {
    const marked = steps.map((d) => (d.period === '2027-03' ? { ...d, alerts: ['cash_negative' as const] } : d));
    render(<AlertsMonth steps={marked} />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Em março de 2027 o caixa fica negativo');
    expect(alert).toHaveAttribute('data-alert', 'cash_negative');
  });
  it('oferece "Ver como resolver" na Conversa', () => {
    const marked = steps.map((d) => (d.period === '2027-03' ? { ...d, alerts: ['cash_negative' as const] } : d));
    render(<AlertsMonth steps={marked} />);
    expect(screen.getByRole('link', { name: 'Ver como resolver' })).toHaveAttribute('href', '/chat');
  });
  it('without alerts, nothing shows', () => {
    const { container } = render(<AlertsMonth steps={steps} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('TableMonths', () => {
  it('shows cash and position for each month, formatted by the core', () => {
    render(<TableMonths steps={steps} />);
    expect(screen.getByRole('row', { name: /janeiro de 2027/ })).toHaveTextContent('R$ 1.390,00');
    expect(screen.getByRole('row', { name: /janeiro de 2027/ })).toHaveTextContent('−R$ 1.090,00');
    expect(screen.getByRole('row', { name: /fevereiro de 2027/ })).toHaveTextContent('R$ 260,00');
  });
});
