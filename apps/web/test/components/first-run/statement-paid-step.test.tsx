// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StatementPaidStep } from '@/components/first-run/statement-paid-step';
import { fakeSend } from './support';

describe('StatementPaidStep', () => {
  it('records nothing when the statement was not paid', async () => {
    const { send } = fakeSend();
    render(<StatementPaidStep batchId="b1" send={send} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Ainda não' }));
    expect(screen.getByRole('status')).toHaveTextContent('vencimento');
    expect(send).not.toHaveBeenCalled();
  });
});
