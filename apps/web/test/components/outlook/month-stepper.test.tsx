// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MonthStepper } from '@/components/outlook/month-stepper';
import { outlookView as view } from '../../fixtures/outlook-view';

const show = (index: number) => {
  const onChange = vi.fn();
  render(<MonthStepper steps={view.steps} marks={view.marks} index={index} onChange={onChange} />);
  return onChange;
};

describe('MonthStepper', () => {
  it('names the month, what is special about it and its balance; red only below zero', async () => {
    const onChange = show(3);
    expect(screen.getByText('Abril, fundo do poço')).toBeInTheDocument();
    expect(screen.getByText('−R$ 1.318').className).toMatch(/text-alert/);
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
    expect(onChange.mock.calls).toEqual([[4], [2]]);
  });
  it('stops at both ends', () => {
    show(0);
    expect(screen.getByRole('button', { name: 'Mês anterior' })).toBeDisabled();
    expect(screen.getByText('R$ 815').className).not.toMatch(/alert/);
  });
  it('and at the last one', () => {
    show(11);
    expect(screen.getByRole('button', { name: 'Próximo mês' })).toBeDisabled();
  });
});
