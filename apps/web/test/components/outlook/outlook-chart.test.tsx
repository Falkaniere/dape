// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { OutlookChart } from '@/components/outlook/outlook-chart';
import { noMarks, outlookView as view, reais } from '../../fixtures/outlook-view';

describe('OutlookChart', () => {
  it('is one image with its answer in words, the 12 months and the three marks', () => {
    render(<OutlookChart outlook={view} label="resumo" onSelect={vi.fn()} />);
    const chart = screen.getByRole('img', { name: 'resumo' });
    expect(chart.querySelectorAll('[data-step]')).toHaveLength(12);
    expect(chart.querySelector('[data-scenario]')).not.toBeNull();
    for (const text of ['Acaba', 'Fundo do poço', 'Volta ao azul', 'chão, R$ 0', 'Jan', 'Dez']) expect(screen.getByText(text)).toBeInTheDocument();
  });
  it('wide, writes the amount of each month on its step, in red only below zero', () => {
    render(<OutlookChart outlook={view} label="resumo" onSelect={vi.fn()} wide />);
    expect(screen.getByText('5.870')).toHaveAttribute('fill', '#3A1D28');
    expect(screen.getByText('−1.318')).toHaveAttribute('fill', '#A82E18');
  });
  it('on a phone there is no room for the amounts', () => {
    render(<OutlookChart outlook={view} label="resumo" onSelect={vi.fn()} />);
    expect(screen.queryByText('5.870')).toBeNull();
  });
  it('says where today is, draws the other scenario lighter and marks the chosen month', () => {
    const { container } = render(<OutlookChart outlook={view} label="resumo" onSelect={vi.fn()} chosen={7} />);
    expect(screen.getByText('hoje')).toBeInTheDocument();
    expect(container.querySelector('[data-scenario]')).toHaveAttribute('stroke', '#8A6372');
    expect(Number(container.querySelector('[data-chosen]')?.getAttribute('x'))).toBeGreaterThan(200);
  });
  it('touching a step chooses the month', () => {
    const onSelect = vi.fn();
    const { container } = render(<OutlookChart outlook={view} label="resumo" onSelect={onSelect} />);
    fireEvent.click(container.querySelector('[data-step="2027-08"]') as Element);
    expect(onSelect).toHaveBeenCalledWith('2027-08');
  });
  it('without a hole there are no marks, no floor line and no other scenario', () => {
    const steps = view.steps.map((s) => ({ ...s, endBalance: reais(100) }));
    const { container } = render(<OutlookChart outlook={{ steps, marks: noMarks, atCeiling: null }} label="resumo" onSelect={vi.fn()} />);
    expect(screen.queryByText(/chão|Acaba/)).toBeNull();
    expect(container.querySelector('[data-scenario]')).toBeNull();
  });
});
