// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StatementPaidStep } from '@/components/first-run/statement-paid-step';

describe('StatementPaidStep', () => {
  it('does not move on without the day of an unpaid statement', async () => {
    const onAnswer = vi.fn();
    const user = userEvent.setup();
    render(<StatementPaidStep onAnswer={onAnswer} />);
    await user.click(screen.getByRole('button', { name: 'Ainda não' }));
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(onAnswer).not.toHaveBeenCalled();
  });
});
