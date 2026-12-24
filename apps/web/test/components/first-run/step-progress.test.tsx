// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StepProgress } from '@/components/first-run/step-progress';
import { FIRST_RUN_STEPS } from '@/server/use-cases/first-run/steps';

describe('StepProgress', () => {
  it('shows the four steps in the design\'s order and marks the current one', async () => {
    const onSelect = vi.fn();
    render(<StepProgress current="debts" locked={false} onSelect={onSelect} />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Renda', 'Dívidas', 'Contas', 'Guardado']);
    expect(FIRST_RUN_STEPS).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'Dívidas' })).toHaveAttribute('aria-current', 'step');
    await userEvent.click(screen.getByRole('button', { name: 'Guardado' }));
    expect(onSelect).toHaveBeenCalledWith('savings');
  });
  it('fills the finished steps and only outlines the current one', () => {
    const { container } = render(<StepProgress current="bills" locked={false} onSelect={() => undefined} />);
    expect([...container.querySelectorAll('[data-state]')].map((b) => b.getAttribute('data-state'))).toEqual(['done', 'done', 'current', 'next']);
  });
  it('without an account, only the first step opens', () => {
    render(<StepProgress current="incomes" locked onSelect={() => undefined} />);
    expect(screen.getAllByRole('button').map((b) => (b as HTMLButtonElement).disabled)).toEqual([false, true, true, true]);
  });
});
